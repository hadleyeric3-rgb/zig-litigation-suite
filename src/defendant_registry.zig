const std = @import("std");

pub const Alias = struct {
    id: []const u8 = "",
    name: []const u8 = "",
    alias_type: []const u8 = "other",
    source_reference: []const u8 = "",
    added_at: i64 = 0,
};

pub const IdentityEvent = struct {
    previous_status: []const u8 = "",
    status: []const u8 = "unverified",
    changed_at: i64 = 0,
    source_reference: []const u8 = "",
    notes: []const u8 = "",
};

pub const Defendant = struct {
    id: []const u8 = "",
    legal_name: []const u8 = "",
    entity_type: []const u8 = "unknown",
    jurisdiction: []const u8 = "",
    identifiers: []const u8 = "",
    notes: []const u8 = "",
    identity_status: []const u8 = "unverified",
    identity_source: []const u8 = "",
    aliases: []Alias = &.{},
    identity_history: []IdentityEvent = &.{},
    created_at: i64 = 0,
    updated_at: i64 = 0,
    archived: bool = false,
};

const Store = struct {
    version: u32 = 1,
    defendants: []Defendant = &.{},
};

const CreateInput = struct {
    legal_name: []const u8 = "",
    entity_type: []const u8 = "unknown",
    jurisdiction: []const u8 = "",
    identifiers: []const u8 = "",
    notes: []const u8 = "",
};

const AliasInput = struct {
    name: []const u8 = "",
    alias_type: []const u8 = "other",
    source_reference: []const u8 = "",
};

const VerifyInput = struct {
    status: []const u8 = "unverified",
    source_reference: []const u8 = "",
    notes: []const u8 = "",
};

const SearchInput = struct {
    query: []const u8 = "",
};

pub fn listDefendants(
    io: std.Io,
    allocator: std.mem.Allocator,
) ![]u8 {
    const store = try load(io, allocator);
    var selected = std.array_list.Managed(Defendant).init(allocator);

    for (store.defendants) |item| {
        if (!item.archived) try selected.append(item);
    }

    return std.json.Stringify.valueAlloc(
        allocator,
        selected.items,
        .{},
    );
}

pub fn createDefendant(
    io: std.Io,
    allocator: std.mem.Allocator,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);

    const input = try std.json.parseFromSliceLeaky(
        CreateInput,
        allocator,
        body,
        .{},
    );

    if (std.mem.trim(u8, input.legal_name, " \t\r\n").len == 0) {
        return error.MissingRequiredField;
    }

    for (store.defendants) |existing| {
        if (!existing.archived and
            std.ascii.eqlIgnoreCase(existing.legal_name, input.legal_name))
        {
            return error.DefendantAlreadyExists;
        }
    }

    const now = std.Io.Timestamp.now(io, .real).toSeconds();

    const id = try std.fmt.allocPrint(
        allocator,
        "defendant-{d}-{d}",
        .{ now, store.defendants.len + 1 },
    );

    const item = Defendant{
        .id = id,
        .legal_name = input.legal_name,
        .entity_type = input.entity_type,
        .jurisdiction = input.jurisdiction,
        .identifiers = input.identifiers,
        .notes = input.notes,
        .created_at = now,
        .updated_at = now,
    };

    const expanded = try allocator.alloc(
        Defendant,
        store.defendants.len + 1,
    );

    @memcpy(expanded[0..store.defendants.len], store.defendants);
    expanded[store.defendants.len] = item;
    store.defendants = expanded;

    try save(io, allocator, store);

    return std.json.Stringify.valueAlloc(allocator, item, .{});
}

pub fn getDefendant(
    io: std.Io,
    allocator: std.mem.Allocator,
    defendant_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);

    for (store.defendants) |item| {
        if (std.mem.eql(u8, item.id, defendant_id)) {
            return std.json.Stringify.valueAlloc(
                allocator,
                item,
                .{},
            );
        }
    }

    return error.DefendantNotFound;
}

pub fn addAlias(
    io: std.Io,
    allocator: std.mem.Allocator,
    defendant_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);

    const input = try std.json.parseFromSliceLeaky(
        AliasInput,
        allocator,
        body,
        .{},
    );

    if (std.mem.trim(u8, input.name, " \t\r\n").len == 0) {
        return error.MissingRequiredField;
    }

    for (store.defendants, 0..) |item, index| {
        if (!std.mem.eql(u8, item.id, defendant_id)) continue;

        for (item.aliases) |existing| {
            if (std.ascii.eqlIgnoreCase(existing.name, input.name)) {
                return error.AliasAlreadyExists;
            }
        }

        const now = std.Io.Timestamp.now(io, .real).toSeconds();

        const alias = Alias{
            .id = try std.fmt.allocPrint(
                allocator,
                "{s}-alias-{d}",
                .{ defendant_id, item.aliases.len + 1 },
            ),
            .name = input.name,
            .alias_type = input.alias_type,
            .source_reference = input.source_reference,
            .added_at = now,
        };

        const expanded = try allocator.alloc(
            Alias,
            item.aliases.len + 1,
        );

        @memcpy(expanded[0..item.aliases.len], item.aliases);
        expanded[item.aliases.len] = alias;

        store.defendants[index].aliases = expanded;
        store.defendants[index].updated_at = now;

        try save(io, allocator, store);

        return std.json.Stringify.valueAlloc(
            allocator,
            store.defendants[index],
            .{},
        );
    }

    return error.DefendantNotFound;
}

pub fn verifyDefendant(
    io: std.Io,
    allocator: std.mem.Allocator,
    defendant_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);

    const input = try std.json.parseFromSliceLeaky(
        VerifyInput,
        allocator,
        body,
        .{},
    );

    const allowed = [_][]const u8{
        "unverified",
        "lead",
        "confirmed",
        "disputed",
    };

    var valid = false;
    for (allowed) |status| {
        if (std.mem.eql(u8, status, input.status)) {
            valid = true;
            break;
        }
    }

    if (!valid) return error.InvalidIdentityStatus;

    if (std.mem.eql(u8, input.status, "confirmed") and
        input.source_reference.len == 0)
    {
        return error.ConfirmationRequiresSource;
    }

    for (store.defendants, 0..) |item, index| {
        if (!std.mem.eql(u8, item.id, defendant_id)) continue;

        const now = std.Io.Timestamp.now(io, .real).toSeconds();

        const event = IdentityEvent{
            .previous_status = item.identity_status,
            .status = input.status,
            .changed_at = now,
            .source_reference = input.source_reference,
            .notes = input.notes,
        };

        const expanded = try allocator.alloc(
            IdentityEvent,
            item.identity_history.len + 1,
        );

        @memcpy(
            expanded[0..item.identity_history.len],
            item.identity_history,
        );

        expanded[item.identity_history.len] = event;

        store.defendants[index].identity_history = expanded;
        store.defendants[index].identity_status = input.status;
        store.defendants[index].identity_source = input.source_reference;
        store.defendants[index].updated_at = now;

        try save(io, allocator, store);

        return std.json.Stringify.valueAlloc(
            allocator,
            store.defendants[index],
            .{},
        );
    }

    return error.DefendantNotFound;
}

pub fn searchDefendants(
    io: std.Io,
    allocator: std.mem.Allocator,
    body: []const u8,
) ![]u8 {
    const input = try std.json.parseFromSliceLeaky(
        SearchInput,
        allocator,
        body,
        .{},
    );

    if (std.mem.trim(u8, input.query, " \t\r\n").len == 0) {
        return error.MissingRequiredField;
    }

    const store = try load(io, allocator);
    var results = std.array_list.Managed(Defendant).init(allocator);

    for (store.defendants) |item| {
        if (item.archived) continue;

        var matched = std.ascii.eqlIgnoreCase(
            item.legal_name,
            input.query,
        );

        if (!matched) {
            for (item.aliases) |alias| {
                if (std.ascii.eqlIgnoreCase(alias.name, input.query)) {
                    matched = true;
                    break;
                }
            }
        }

        if (matched) try results.append(item);
    }

    return std.json.Stringify.valueAlloc(
        allocator,
        results.items,
        .{},
    );
}

fn load(
    io: std.Io,
    allocator: std.mem.Allocator,
) !Store {
    const cwd = std.Io.Dir.cwd();

    try cwd.createDirPath(io, "data");

    const contents = cwd.readFileAlloc(
        io,
        "data/defendants.json",
        allocator,
        .limited(4 * 1024 * 1024),
    ) catch |err| {
        if (err == error.FileNotFound) return .{};
        return err;
    };

    return std.json.parseFromSliceLeaky(
        Store,
        allocator,
        contents,
        .{},
    );
}

fn save(
    io: std.Io,
    allocator: std.mem.Allocator,
    store: Store,
) !void {
    const cwd = std.Io.Dir.cwd();

    try cwd.createDirPath(io, "data");

    const contents = try std.json.Stringify.valueAlloc(
        allocator,
        store,
        .{ .whitespace = .indent_2 },
    );
    defer allocator.free(contents);

    var atomic_file = try cwd.createFileAtomic(
        io,
        "data/defendants.json",
        .{ .replace = true },
    );
    defer atomic_file.deinit(io);

    try atomic_file.file.writeStreamingAll(io, contents);
    try atomic_file.file.sync(io);
    try atomic_file.replace(io);
}
