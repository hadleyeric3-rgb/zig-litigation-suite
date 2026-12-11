const std = @import("std");

pub const Source = struct {
    id: []const u8 = "",
    title: []const u8 = "",
    url: []const u8 = "",
    issuing_organization: []const u8 = "",
    document_reference: []const u8 = "",
    retrieved_at: i64 = 0,
    notes: []const u8 = "",
};

pub const Verification = struct {
    id: []const u8 = "",
    status: []const u8 = "unverified",
    verified_at: i64 = 0,
    verifier_notes: []const u8 = "",
    source_id: []const u8 = "",
};

pub const Fund = struct {
    id: []const u8 = "",
    case_id: []const u8 = "",
    defendant_id: []const u8 = "",
    name: []const u8 = "",
    record_type: []const u8 = "settlement_fund",
    status: []const u8 = "unverified",
    amount: []const u8 = "",
    currency: []const u8 = "USD",
    disclosure_date: []const u8 = "",
    administrator: []const u8 = "",
    public_reference: []const u8 = "",
    notes: []const u8 = "",
    created_at: i64 = 0,
    updated_at: i64 = 0,
    archived: bool = false,
    sources: []const Source = &.{},
    verification_history: []const Verification = &.{},
};

pub const Research = struct {
    id: []const u8 = "",
    case_id: []const u8 = "",
    defendant_id: []const u8 = "",
    query: []const u8 = "",
    status: []const u8 = "pending",
    created_at: i64 = 0,
    updated_at: i64 = 0,
    notes: []const u8 = "",
};

const Store = struct {
    version: u32 = 1,
    funds: []const Fund = &.{},
    research: []const Research = &.{},
};

const CreateInput = struct {
    defendant_id: []const u8 = "",
    name: []const u8 = "",
    record_type: []const u8 = "settlement_fund",
    amount: []const u8 = "",
    currency: []const u8 = "USD",
    disclosure_date: []const u8 = "",
    administrator: []const u8 = "",
    public_reference: []const u8 = "",
    notes: []const u8 = "",
};

pub fn listForCase(
    io: std.Io,
    allocator: std.mem.Allocator,
    case_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);

    var count: usize = 0;
    for (store.funds) |fund| {
        if (std.mem.eql(u8, fund.case_id, case_id) and !fund.archived) {
            count += 1;
        }
    }

    const selected = try allocator.alloc(Fund, count);
    var index: usize = 0;

    for (store.funds) |fund| {
        if (std.mem.eql(u8, fund.case_id, case_id) and !fund.archived) {
            selected[index] = fund;
            index += 1;
        }
    }

    return std.json.Stringify.valueAlloc(allocator, selected, .{});
}

pub fn createForCase(
    io: std.Io,
    allocator: std.mem.Allocator,
    case_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);

    const input = try std.json.parseFromSliceLeaky(
        CreateInput,
        allocator,
        body,
        .{},
    );

    if (case_id.len == 0 or input.defendant_id.len == 0 or input.name.len == 0) {
        return error.MissingRequiredField;
    }

    const now = std.Io.Timestamp.now(io, .real).toSeconds();
    const new_id = try std.fmt.allocPrint(
        allocator,
        "fund-{d:0>8}",
        .{store.funds.len + 1},
    );

    const fund = Fund{
        .id = new_id,
        .case_id = case_id,
        .defendant_id = input.defendant_id,
        .name = input.name,
        .record_type = input.record_type,
        .status = "unverified",
        .amount = input.amount,
        .currency = input.currency,
        .disclosure_date = input.disclosure_date,
        .administrator = input.administrator,
        .public_reference = input.public_reference,
        .notes = input.notes,
        .created_at = now,
        .updated_at = now,
    };

    const expanded = try allocator.alloc(Fund, store.funds.len + 1);
    @memcpy(expanded[0..store.funds.len], store.funds);
    expanded[store.funds.len] = fund;
    store.funds = expanded;

    try save(io, allocator, store);

    return std.json.Stringify.valueAlloc(allocator, fund, .{});
}

fn load(io: std.Io, allocator: std.mem.Allocator) !Store {
    const cwd = std.Io.Dir.cwd();

    try cwd.createDirPath(io, "data");

    const contents = cwd.readFileAlloc(
        io,
        "data/settlement-funds.json",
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

    try cwd.writeFile(io, .{
        .sub_path = "data/settlement-funds.json",
        .data = contents,
    });
}
