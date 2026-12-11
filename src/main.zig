const std = @import("std");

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
