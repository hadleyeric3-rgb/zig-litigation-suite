const std = @import("std");
const settlement_funds = @import("settlement_funds.zig");
const defendant_registry = @import("defendant_registry.zig");

const html = @embedFile("web/index.html");
const css = @embedFile("web/style.css");
const js = @embedFile("web/app.js");
const workflow_js = @embedFile("web/workflow.js");
const attorney_js = @embedFile("web/attorney.js");

const MAX_REQUEST = 64 * 1024;
const MAX_HEADER = 16 * 1024;
const MAX_BODY = 48 * 1024;

const Request = struct {
    method: []const u8,
    path: []const u8,
    body: []const u8,
    content_length: usize,
};

pub fn main() !void {
    var threaded = std.Io.Threaded.init(std.heap.page_allocator, .{});
    defer threaded.deinit();

    const io = threaded.io();
    const address = try std.Io.net.IpAddress.parse("127.0.0.1", 8787);
    var server = try address.listen(io, .{
        .mode = .stream,
        .reuse_address = true,
        .kernel_backlog = 32,
    });
    defer server.deinit(io);

    std.debug.print(
        "\nZIG FEDERAL LITIGATION SUITE\nhttp://127.0.0.1:8787\nPress Ctrl+C to stop.\n\n",
        .{},
    );

    while (true) {
        const stream = server.accept(io) catch |err| {
            std.debug.print("Accept error: {s}\n", .{@errorName(err)});
            continue;
        };

        handleRequest(io, stream) catch |err| {
            std.debug.print("Request error: {s}\n", .{@errorName(err)});
        };

        stream.close(io);
    }
}

fn handleRequest(io: std.Io, stream: std.Io.net.Stream) !void {
    var buffer: [MAX_REQUEST]u8 = undefined;
    var used: usize = 0;
    var header_end: ?usize = null;
    var expected_body: usize = 0;

    while (used < buffer.len) {
        var vectors = [_][]u8{buffer[used..]};
        const count = try stream.read(io, vectors[0..]);

        if (count == 0) break;
        used += count;

        if (header_end == null) {
            if (std.mem.indexOf(u8, buffer[0..used], "\r\n\r\n")) |position| {
                const total_header_size = position + 4;

                if (total_header_size > MAX_HEADER) {
                    try send(
                        io,
                        stream,
                        "431 Request Header Fields Too Large",
                        "application/json",
                        "{\"error\":\"Request headers too large\"}",
                    );
                    return;
                }

                header_end = total_header_size;

                expected_body = parseContentLength(buffer[0..position]) catch |err| {
                    if (err == error.UnsupportedTransferEncoding) {
                        try send(
                            io,
                            stream,
                            "501 Not Implemented",
                            "application/json",
                            "{\"error\":\"Transfer-Encoding is not supported\"}",
                        );
                    } else {
                        try send(
                            io,
                            stream,
                            "400 Bad Request",
                            "application/json",
                            "{\"error\":\"Invalid or conflicting request framing\"}",
                        );
                    }
                    return;
                };

                if (expected_body > MAX_BODY) {
                    try send(
                        io,
                        stream,
                        "413 Content Too Large",
                        "application/json",
                        "{\"error\":\"Request body too large\"}",
                    );
                    return;
                }
            }
        }

        if (header_end) |position| {
            if (used >= position + expected_body) break;
        }
    }

    const end = header_end orelse {
        if (used == buffer.len) {
            try send(
                io,
                stream,
                "431 Request Header Fields Too Large",
                "application/json",
                "{\"error\":\"Request headers too large\"}",
            );
        } else {
            try send(
                io,
                stream,
                "400 Bad Request",
                "application/json",
                "{\"error\":\"Incomplete HTTP headers\"}",
            );
        }
        return;
    };

    if (used < end + expected_body) {
        try send(
            io,
            stream,
            "400 Bad Request",
            "application/json",
            "{\"error\":\"Incomplete request body\"}",
        );
        return;
    }

    const request = parseRequest(buffer[0..used], end, expected_body) catch {
        try send(
            io,
            stream,
            "400 Bad Request",
            "application/json",
            "{\"error\":\"Malformed HTTP request\"}",
        );
        return;
    };

    std.debug.print("{s} {s}\n", .{ request.method, request.path });

    if (try handleDefendantRegistryApi(io, stream, request)) return;
    if (try handleSettlementFundsApi(io, stream, request)) return;

    if (!std.mem.eql(u8, request.method, "GET")) {
        try send(
            io,
            stream,
            "405 Method Not Allowed",
            "application/json",
            "{\"error\":\"Method not supported yet\"}",
        );
        return;
    }

    if (std.mem.eql(u8, request.path, "/") or
        std.mem.eql(u8, request.path, "/index.html"))
    {
        try send(io, stream, "200 OK", "text/html; charset=utf-8", html);
    } else if (std.mem.eql(u8, request.path, "/style.css")) {
        try send(io, stream, "200 OK", "text/css; charset=utf-8", css);
    } else if (std.mem.eql(u8, request.path, "/app.js")) {
        try send(io, stream, "200 OK", "application/javascript; charset=utf-8", js);
    } else if (std.mem.eql(u8, request.path, "/workflow.js")) {
        try send(io, stream, "200 OK", "application/javascript; charset=utf-8", workflow_js);
    } else if (std.mem.eql(u8, request.path, "/attorney.js")) {
        try send(io, stream, "200 OK", "application/javascript; charset=utf-8", attorney_js);
    } else if (std.mem.eql(u8, request.path, "/health")) {
        try send(
            io,
            stream,
            "200 OK",
            "application/json",
            "{\"status\":\"ok\",\"application\":\"zig-litigation-suite\"}",
        );
    } else if (std.mem.startsWith(u8, request.path, "/api/")) {
        try send(
            io,
            stream,
            "501 Not Implemented",
            "application/json",
            "{\"error\":\"API endpoint not implemented yet\"}",
        );
    } else {
        try send(
            io,
            stream,
            "404 Not Found",
            "application/json",
            "{\"error\":\"Not found\"}",
        );
    }

    _ = request.body;
    _ = request.content_length;
}

fn handleSettlementFundsApi(
    io: std.Io,
    stream: std.Io.net.Stream,
    request: Request,
) !bool {
    const case_prefix = "/api/cases/";
    const case_suffix = "/settlement-funds";

    var arena = std.heap.ArenaAllocator.init(std.heap.page_allocator);
    defer arena.deinit();
    const allocator = arena.allocator();

    var payload: []u8 = undefined;
    var status: []const u8 = "200 OK";

    const research_suffix = "/settlement-research";
    const research_prefix = "/api/settlement-research/";

    if (std.mem.startsWith(u8, request.path, case_prefix) and
        std.mem.endsWith(u8, request.path, research_suffix))
    {
        const case_id = request.path[case_prefix.len .. request.path.len - research_suffix.len];
        if (case_id.len == 0 or std.mem.indexOfScalar(u8, case_id, '/') != null) {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid case identifier\"}");
            return true;
        }
        if (std.mem.eql(u8, request.method, "GET")) {
            payload = settlement_funds.listResearchForCase(io, allocator, case_id) catch {
                try send(io, stream, "500 Internal Server Error", "application/json", "{\"error\":\"Unable to read research records\"}");
                return true;
            };
        } else if (std.mem.eql(u8, request.method, "POST")) {
            payload = settlement_funds.createResearchForCase(io, allocator, case_id, request.body) catch {
                try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Research query, case ID, and defendant ID are required\"}");
                return true;
            };
            status = "201 Created";
        } else {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use GET or POST\"}");
            return true;
        }
    } else if (std.mem.eql(u8, request.path, "/api/settlement-research/search")) {
        if (!std.mem.eql(u8, request.method, "POST")) {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use POST\"}");
            return true;
        }
        payload = settlement_funds.searchResearchByDefendantBody(io, allocator, request.body) catch {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"A defendant_id is required\"}");
            return true;
        };
    } else if (std.mem.startsWith(u8, request.path, research_prefix) and
        std.mem.endsWith(u8, request.path, "/history"))
    {
        const research_id = request.path[research_prefix.len .. request.path.len - "/history".len];

        if (research_id.len == 0 or std.mem.indexOfScalar(u8, research_id, '/') != null) {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid research identifier\"}");
            return true;
        }

        if (!std.mem.eql(u8, request.method, "GET")) {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use GET\"}");
            return true;
        }

        payload = settlement_funds.getResearchHistory(
            io,
            allocator,
            research_id,
        ) catch {
            try send(io, stream, "404 Not Found", "application/json", "{\"error\":\"Research record not found\"}");
            return true;
        };
    } else if (std.mem.startsWith(u8, request.path, research_prefix)) {
        const research_id = request.path[research_prefix.len..];
        if (research_id.len == 0 or std.mem.indexOfScalar(u8, research_id, '/') != null) {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid research identifier\"}");
            return true;
        }
        if (!std.mem.eql(u8, request.method, "POST")) {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use POST\"}");
            return true;
        }
        payload = settlement_funds.updateResearch(io, allocator, research_id, request.body) catch {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid research status or record not found\"}");
            return true;
        };
    } else if (std.mem.startsWith(u8, request.path, case_prefix) and
        std.mem.endsWith(u8, request.path, case_suffix))
    {
        const case_id = request.path[case_prefix.len .. request.path.len - case_suffix.len];
        if (case_id.len == 0 or std.mem.indexOfScalar(u8, case_id, '/') != null) {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid case identifier\"}");
            return true;
        }

        if (std.mem.eql(u8, request.method, "GET")) {
            payload = settlement_funds.listForCase(io, allocator, case_id) catch {
                try send(io, stream, "500 Internal Server Error", "application/json", "{\"error\":\"Unable to read settlement records\"}");
                return true;
            };
        } else if (std.mem.eql(u8, request.method, "POST")) {
            payload = settlement_funds.createForCase(
                io,
                allocator,
                case_id,
                request.body,
            ) catch |err| {
                const message = if (err == error.MissingRequiredField)
                    "{\"error\":\"case ID, defendant ID, and name are required\"}"
                else
                    "{\"error\":\"Invalid request or unable to save settlement record\"}";
                try send(io, stream, "400 Bad Request", "application/json", message);
                return true;
            };
            status = "201 Created";
        } else {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use GET or POST\"}");
            return true;
        }
    } else if (std.mem.eql(u8, request.path, "/api/settlement-funds/search")) {
        if (!std.mem.eql(u8, request.method, "POST")) {
            try send(io, stream, "405 Method Not Allowed", "application/json", "{\"error\":\"Use POST\"}");
            return true;
        }
        payload = settlement_funds.searchByDefendantBody(
            io,
            allocator,
            request.body,
        ) catch {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"A defendant_id is required\"}");
            return true;
        };
    } else if (std.mem.startsWith(u8, request.path, "/api/settlement-funds/")) {
        const rest = request.path["/api/settlement-funds/".len..];
        const slash = std.mem.indexOfScalar(u8, rest, '/') orelse rest.len;
        const fund_id = rest[0..slash];
        const action = if (slash < rest.len) rest[slash + 1 ..] else "";

        if (fund_id.len == 0 or std.mem.indexOfScalar(u8, fund_id, '/') != null) {
            try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Invalid fund identifier\"}");
            return true;
        }

        if (action.len == 0 and std.mem.eql(u8, request.method, "GET")) {
            payload = settlement_funds.getFund(io, allocator, fund_id) catch {
                try send(io, stream, "404 Not Found", "application/json", "{\"error\":\"Settlement record not found\"}");
                return true;
            };
        } else if (std.mem.eql(u8, action, "sources") and
            std.mem.eql(u8, request.method, "GET"))
        {
            payload = settlement_funds.listSources(io, allocator, fund_id) catch {
                try send(io, stream, "404 Not Found", "application/json", "{\"error\":\"Settlement record not found\"}");
                return true;
            };
        } else if (std.mem.eql(u8, action, "sources") and
            std.mem.eql(u8, request.method, "POST"))
        {
            payload = settlement_funds.addSource(
                io,
                allocator,
                fund_id,
                request.body,
            ) catch {
                try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Unable to attach source; check record ID and title\"}");
                return true;
            };
            status = "201 Created";
        } else if (std.mem.eql(u8, action, "verify") and
            std.mem.eql(u8, request.method, "POST"))
        {
            payload = settlement_funds.verifyFund(
                io,
                allocator,
                fund_id,
                request.body,
            ) catch {
                try send(io, stream, "400 Bad Request", "application/json", "{\"error\":\"Verification rejected; check status and source requirements\"}");
                return true;
            };
        } else if (std.mem.eql(u8, action, "archive") and
            std.mem.eql(u8, request.method, "POST"))
        {
            payload = settlement_funds.archiveFund(
                io,
                allocator,
                fund_id,
            ) catch {
                try send(io, stream, "404 Not Found", "application/json", "{\"error\":\"Settlement record not found\"}");
                return true;
            };
        } else {
            try send(io, stream, "404 Not Found", "application/json", "{\"error\":\"Unknown settlement endpoint or method\"}");
            return true;
        }
    } else {
        return false;
    }

    try send(io, stream, status, "application/json; charset=utf-8", payload);
    return true;
}

fn handleDefendantRegistryApi(
    io: std.Io,
    stream: std.Io.net.Stream,
    request: Request,
) !bool {
    const prefix = "/api/defendants/";
    const path = request.path;
    const is_get = std.mem.eql(u8, request.method, "GET");
    const is_post = std.mem.eql(u8, request.method, "POST");

    var arena = std.heap.ArenaAllocator.init(std.heap.page_allocator);
    defer arena.deinit();
    const allocator = arena.allocator();

    var handled = true;
    var status: []const u8 = "200 OK";
    var payload: []const u8 = "";

    if (std.mem.eql(u8, path, "/api/defendants")) {
        if (is_get) {
            payload = defendant_registry.listDefendants(io, allocator) catch |err| blk: {
                std.debug.print("Defendant list error: {s}\n", .{@errorName(err)});
                status = "500 Internal Server Error";
                break :blk "{\"error\":\"Unable to list defendants\"}";
            };
        } else if (is_post) {
            payload = defendant_registry.createDefendant(io, allocator, request.body) catch |err| blk: {
                std.debug.print("Defendant create error: {s}\n", .{@errorName(err)});
                switch (err) {
                    error.MissingRequiredField => {
                        status = "400 Bad Request";
                        break :blk "{\"error\":\"Legal name is required\"}";
                    },
                    error.DefendantAlreadyExists => {
                        status = "409 Conflict";
                        break :blk "{\"error\":\"Defendant already exists\"}";
                    },
                    else => {
                        status = "500 Internal Server Error";
                        break :blk "{\"error\":\"Unable to create defendant\"}";
                    },
                }
            };
            status = "201 Created";
        } else {
            status = "405 Method Not Allowed";
            payload = "{\"error\":\"Method not allowed\"}";
        }
    } else if (std.mem.eql(u8, path, "/api/defendants/search")) {
        if (!is_post) {
            status = "405 Method Not Allowed";
            payload = "{\"error\":\"Search requires POST\"}";
        } else {
            payload = defendant_registry.searchDefendants(io, allocator, request.body) catch |err| blk: {
                std.debug.print("Defendant search error: {s}\n", .{@errorName(err)});
                status = if (err == error.MissingRequiredField) "400 Bad Request" else "500 Internal Server Error";
                break :blk if (err == error.MissingRequiredField)
                    "{\"error\":\"Search query is required\"}"
                else
                    "{\"error\":\"Unable to search defendants\"}";
            };
        }
    } else if (std.mem.startsWith(u8, path, prefix)) {
        const tail = path[prefix.len..];
        if (tail.len == 0) {
            status = "404 Not Found";
            payload = "{\"error\":\"Defendant route requires an ID\"}";
        } else if (std.mem.indexOfScalar(u8, tail, '/')) |slash| {
            const defendant_id = tail[0..slash];
            const action = tail[slash + 1 ..];

            if (defendant_id.len == 0) {
                status = "404 Not Found";
                payload = "{\"error\":\"Defendant not found\"}";
            } else if (std.mem.eql(u8, action, "aliases")) {
                if (!is_post) {
                    status = "405 Method Not Allowed";
                    payload = "{\"error\":\"Alias creation requires POST\"}";
                } else {
                    payload = defendant_registry.addAlias(
                        io,
                        allocator,
                        defendant_id,
                        request.body,
                    ) catch |err| blk: {
                        std.debug.print("Defendant alias error: {s}\n", .{@errorName(err)});
                        switch (err) {
                            error.DefendantNotFound => {
                                status = "404 Not Found";
                                break :blk "{\"error\":\"Defendant not found\"}";
                            },
                            error.MissingRequiredField => {
                                status = "400 Bad Request";
                                break :blk "{\"error\":\"Alias name is required\"}";
                            },
                            error.AliasAlreadyExists => {
                                status = "409 Conflict";
                                break :blk "{\"error\":\"Alias already exists\"}";
                            },
                            else => {
                                status = "500 Internal Server Error";
                                break :blk "{\"error\":\"Unable to add alias\"}";
                            },
                        }
                    };
                    status = "201 Created";
                }
            } else if (std.mem.eql(u8, action, "verify")) {
                if (!is_post) {
                    status = "405 Method Not Allowed";
                    payload = "{\"error\":\"Verification requires POST\"}";
                } else {
                    payload = defendant_registry.verifyDefendant(
                        io,
                        allocator,
                        defendant_id,
                        request.body,
                    ) catch |err| blk: {
                        std.debug.print("Defendant verification error: {s}\n", .{@errorName(err)});
                        switch (err) {
                            error.DefendantNotFound => {
                                status = "404 Not Found";
                                break :blk "{\"error\":\"Defendant not found\"}";
                            },
                            error.InvalidIdentityStatus => {
                                status = "400 Bad Request";
                                break :blk "{\"error\":\"Invalid identity status\"}";
                            },
                            error.ConfirmationRequiresSource => {
                                status = "400 Bad Request";
                                break :blk "{\"error\":\"Confirmation requires a source reference\"}";
                            },
                            else => {
                                status = "500 Internal Server Error";
                                break :blk "{\"error\":\"Unable to verify defendant\"}";
                            },
                        }
                    };
                }
            } else {
                status = "404 Not Found";
                payload = "{\"error\":\"Unknown defendant action\"}";
            }
        } else if (is_get) {
            payload = defendant_registry.getDefendant(
                io,
                allocator,
                tail,
            ) catch |err| blk: {
                std.debug.print("Defendant retrieval error: {s}\n", .{@errorName(err)});
                status = if (err == error.DefendantNotFound) "404 Not Found" else "500 Internal Server Error";
                break :blk if (err == error.DefendantNotFound)
                    "{\"error\":\"Defendant not found\"}"
                else
                    "{\"error\":\"Unable to retrieve defendant\"}";
            };
        } else {
            status = "405 Method Not Allowed";
            payload = "{\"error\":\"Defendant retrieval requires GET\"}";
        }
    } else {
        handled = false;
    }

    if (!handled) return false;

    try send(io, stream, status, "application/json; charset=utf-8", payload);
    return true;
}

fn parseRequest(
    raw: []const u8,
    header_end: usize,
    content_length: usize,
) !Request {
    const first_line_end = std.mem.indexOf(u8, raw, "\r\n") orelse
        return error.InvalidRequest;

    const line = raw[0..first_line_end];

    const first_space = std.mem.indexOfScalar(u8, line, ' ') orelse
        return error.InvalidRequest;

    const second_space_rel = std.mem.indexOfScalar(
        u8,
        line[first_space + 1 ..],
        ' ',
    ) orelse return error.InvalidRequest;

    const second_space = first_space + 1 + second_space_rel;

    const method = line[0..first_space];
    const target = line[first_space + 1 .. second_space];
    const version = line[second_space + 1 ..];

    if (method.len == 0 or target.len == 0) return error.InvalidRequest;

    if (!std.mem.eql(u8, version, "HTTP/1.0") and
        !std.mem.eql(u8, version, "HTTP/1.1"))
    {
        return error.InvalidRequest;
    }

    if (target[0] != '/') return error.InvalidRequest;

    const path = if (std.mem.indexOfScalar(u8, target, '?')) |query|
        target[0..query]
    else
        target;

    return .{
        .method = method,
        .path = path,
        .body = raw[header_end .. header_end + content_length],
        .content_length = content_length,
    };
}

fn parseContentLength(headers: []const u8) !usize {
    var lines = std.mem.splitSequence(u8, headers, "\r\n");
    _ = lines.next();

    var result: usize = 0;
    var content_length_seen = false;
    var transfer_encoding_seen = false;

    while (lines.next()) |line| {
        const colon = std.mem.indexOfScalar(u8, line, ':') orelse
            return error.InvalidHeader;

        const name = std.mem.trim(u8, line[0..colon], " \t");
        const value = std.mem.trim(u8, line[colon + 1 ..], " \t");

        if (name.len == 0) return error.InvalidHeader;

        if (std.ascii.eqlIgnoreCase(name, "content-length")) {
            const parsed = try std.fmt.parseInt(usize, value, 10);

            if (content_length_seen and parsed != result) {
                return error.InvalidRequestFraming;
            }

            result = parsed;
            content_length_seen = true;
        }

        if (std.ascii.eqlIgnoreCase(name, "transfer-encoding")) {
            transfer_encoding_seen = true;
        }
    }

    if (transfer_encoding_seen and content_length_seen) {
        return error.InvalidRequestFraming;
    }

    if (transfer_encoding_seen) {
        return error.UnsupportedTransferEncoding;
    }

    return result;
}

fn send(
    io: std.Io,
    stream: std.Io.net.Stream,
    status: []const u8,
    content_type: []const u8,
    body: []const u8,
) !void {
    var buffer: [1024]u8 = undefined;
    var writer = stream.writer(io, &buffer);

    try writer.interface.print(
        "HTTP/1.1 {s}\r\nContent-Type: {s}\r\nContent-Length: {d}\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\n\r\n",
        .{ status, content_type, body.len },
    );

    try writer.interface.writeAll(body);
    try writer.interface.flush();
}
