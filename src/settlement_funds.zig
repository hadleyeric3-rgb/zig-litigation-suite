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
    sources: []Source = &.{},
    verification_history: []Verification = &.{},
};

pub const ResearchStatusEvent = struct {
    previous_status: []const u8 = "",
    status: []const u8 = "pending",
    changed_at: i64 = 0,
    notes: []const u8 = "",
    source_reference: []const u8 = "",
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
    status_history: []ResearchStatusEvent = &.{},
};

const Store = struct {
    version: u32 = 1,
    funds: []Fund = &.{},
    research: []Research = &.{},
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

const SourceInput = struct {
    title: []const u8 = "",
    url: []const u8 = "",
    issuing_organization: []const u8 = "",
    document_reference: []const u8 = "",
    notes: []const u8 = "",
};

const VerificationInput = struct {
    status: []const u8 = "unverified",
    verifier_notes: []const u8 = "",
    source_id: []const u8 = "",
};

pub fn getFund(
    io: std.Io,
    allocator: std.mem.Allocator,
    fund_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    for (store.funds) |fund| {
        if (std.mem.eql(u8, fund.id, fund_id)) {
            return std.json.Stringify.valueAlloc(allocator, fund, .{});
        }
    }
    return error.FundNotFound;
}

pub fn addSource(
    io: std.Io,
    allocator: std.mem.Allocator,
    fund_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);
    const input = try std.json.parseFromSliceLeaky(
        SourceInput,
        allocator,
        body,
        .{},
    );
    if (input.title.len == 0) return error.MissingRequiredField;

    for (store.funds, 0..) |fund, i| {
        if (!std.mem.eql(u8, fund.id, fund_id)) continue;

        const now = std.Io.Timestamp.now(io, .real).toSeconds();
        const source = Source{
            .id = try std.fmt.allocPrint(allocator, "source-{d}", .{fund.sources.len + 1}),
            .title = input.title,
            .url = input.url,
            .issuing_organization = input.issuing_organization,
            .document_reference = input.document_reference,
            .retrieved_at = now,
            .notes = input.notes,
        };

        const sources = try allocator.alloc(Source, fund.sources.len + 1);
        @memcpy(sources[0..fund.sources.len], fund.sources);
        sources[fund.sources.len] = source;

        store.funds[i].sources = sources;
        store.funds[i].updated_at = now;
        try save(io, allocator, store);
        return std.json.Stringify.valueAlloc(allocator, source, .{});
    }
    return error.FundNotFound;
}

pub fn listSources(
    io: std.Io,
    allocator: std.mem.Allocator,
    fund_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    for (store.funds) |fund| {
        if (std.mem.eql(u8, fund.id, fund_id)) {
            return std.json.Stringify.valueAlloc(allocator, fund.sources, .{});
        }
    }
    return error.FundNotFound;
}

const DefendantSearchInput = struct {
    defendant_id: []const u8 = "",
};

pub fn searchByDefendantBody(
    io: std.Io,
    allocator: std.mem.Allocator,
    body: []const u8,
) ![]u8 {
    const input = try std.json.parseFromSliceLeaky(
        DefendantSearchInput,
        allocator,
        body,
        .{},
    );
    if (input.defendant_id.len == 0) return error.MissingRequiredField;
    return searchByDefendant(io, allocator, input.defendant_id);
}

pub fn verifyFund(
    io: std.Io,
    allocator: std.mem.Allocator,
    fund_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);
    const input = try std.json.parseFromSliceLeaky(
        VerificationInput,
        allocator,
        body,
        .{},
    );

    if (!std.mem.eql(u8, input.status, "confirmed") and
        !std.mem.eql(u8, input.status, "lead") and
        !std.mem.eql(u8, input.status, "unverified"))
    {
        return error.InvalidVerificationStatus;
    }

    for (store.funds, 0..) |fund, i| {
        if (!std.mem.eql(u8, fund.id, fund_id)) continue;

        if (std.mem.eql(u8, input.status, "confirmed") and input.source_id.len == 0) {
            return error.ConfirmationRequiresSource;
        }

        if (input.source_id.len > 0) {
            var source_found = false;
            for (fund.sources) |source| {
                if (std.mem.eql(u8, source.id, input.source_id)) {
                    source_found = true;
                    break;
                }
            }
            if (!source_found) return error.InvalidSourceReference;
        }

        const now = std.Io.Timestamp.now(io, .real).toSeconds();
        const event = Verification{
            .id = try std.fmt.allocPrint(
                allocator,
                "verification-{d}",
                .{fund.verification_history.len + 1},
            ),
            .status = input.status,
            .verified_at = now,
            .verifier_notes = input.verifier_notes,
            .source_id = input.source_id,
        };

        const history = try allocator.alloc(
            Verification,
            fund.verification_history.len + 1,
        );
        @memcpy(history[0..fund.verification_history.len], fund.verification_history);
        history[fund.verification_history.len] = event;

        store.funds[i].verification_history = history;
        store.funds[i].status = input.status;
        store.funds[i].updated_at = now;

        try save(io, allocator, store);
        return std.json.Stringify.valueAlloc(allocator, store.funds[i], .{});
    }
    return error.FundNotFound;
}

pub fn archiveFund(
    io: std.Io,
    allocator: std.mem.Allocator,
    fund_id: []const u8,
) ![]u8 {
    var store = try load(io, allocator);
    for (store.funds, 0..) |fund, i| {
        if (!std.mem.eql(u8, fund.id, fund_id)) continue;

        store.funds[i].archived = true;
        store.funds[i].updated_at =
            std.Io.Timestamp.now(io, .real).toSeconds();

        try save(io, allocator, store);
        return std.json.Stringify.valueAlloc(allocator, store.funds[i], .{});
    }
    return error.FundNotFound;
}

pub fn searchByDefendant(
    io: std.Io,
    allocator: std.mem.Allocator,
    defendant_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    var count: usize = 0;

    for (store.funds) |fund| {
        if (!fund.archived and
            std.mem.eql(u8, fund.defendant_id, defendant_id))
        {
            count += 1;
        }
    }

    const results = try allocator.alloc(Fund, count);
    var index: usize = 0;
    for (store.funds) |fund| {
        if (!fund.archived and
            std.mem.eql(u8, fund.defendant_id, defendant_id))
        {
            results[index] = fund;
            index += 1;
        }
    }

    return std.json.Stringify.valueAlloc(allocator, results, .{});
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

    var atomic_file = try cwd.createFileAtomic(
        io,
        "data/settlement-funds.json",
        .{ .replace = true },
    );
    defer atomic_file.deinit(io);

    try atomic_file.file.writeStreamingAll(io, contents);
    try atomic_file.file.sync(io);
    try atomic_file.replace(io);
}

// SETTLEMENT RESEARCH LIFECYCLE

const ResearchInput = struct {
    defendant_id: []const u8 = "",
    query: []const u8 = "",
    notes: []const u8 = "",
};

const ResearchUpdateInput = struct {
    status: []const u8 = "",
    notes: []const u8 = "",
};

pub fn listResearchForCase(
    io: std.Io,
    allocator: std.mem.Allocator,
    case_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    var selected = std.array_list.Managed(Research).init(allocator);

    for (store.research) |item| {
        if (std.mem.eql(u8, item.case_id, case_id)) {
            try selected.append(item);
        }
    }

    return std.json.Stringify.valueAlloc(
        allocator,
        selected.items,
        .{},
    );
}

pub fn createResearchForCase(
    io: std.Io,
    allocator: std.mem.Allocator,
    case_id: []const u8,
    body: []const u8,
) ![]u8 {
    var store = try load(io, allocator);
    const input = try std.json.parseFromSliceLeaky(
        ResearchInput,
        allocator,
        body,
        .{},
    );

    if (case_id.len == 0 or input.defendant_id.len == 0 or input.query.len == 0) {
        return error.MissingRequiredField;
    }

    const now = std.Io.Timestamp.now(io, .real).toSeconds();
    const id = try std.fmt.allocPrint(
        allocator,
        "research-{d}-{d}",
        .{ now, store.research.len + 1 },
    );

    const item = Research{
        .id = id,
        .case_id = case_id,
        .defendant_id = input.defendant_id,
        .query = input.query,
        .status = "pending",
        .created_at = now,
        .updated_at = now,
        .notes = input.notes,
    };

    const expanded = try allocator.alloc(Research, store.research.len + 1);
    @memcpy(expanded[0..store.research.len], store.research);
    expanded[store.research.len] = item;
    store.research = expanded;

    try save(io, allocator, store);

    return std.json.Stringify.valueAlloc(allocator, item, .{});
}

pub fn updateResearch(
    io: std.Io,
    allocator: std.mem.Allocator,
    research_id: []const u8,
    body: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    const input = try std.json.parseFromSliceLeaky(
        ResearchUpdateInput,
        allocator,
        body,
        .{},
    );

    if (research_id.len == 0) return error.MissingRequiredField;

    const allowed = [_][]const u8{
        "pending",
        "investigating",
        "lead_found",
        "no_public_record_found",
        "completed",
        "rejected",
    };

    var valid_status = false;
    for (allowed) |status| {
        if (std.mem.eql(u8, input.status, status)) {
            valid_status = true;
            break;
        }
    }
    if (!valid_status) return error.InvalidResearchStatus;

    for (store.research) |*item| {
        if (std.mem.eql(u8, item.id, research_id)) {
            const previous_status = item.status;
            const changed_at = std.Io.Timestamp.now(io, .real).toSeconds();

            if (!std.mem.eql(u8, previous_status, input.status)) {
                const old_history = item.status_history;
                const new_history = try allocator.alloc(
                    ResearchStatusEvent,
                    old_history.len + 1,
                );

                for (old_history, 0..) |event, index| {
                    new_history[index] = event;
                }

                new_history[old_history.len] = .{
                    .previous_status = previous_status,
                    .status = input.status,
                    .changed_at = changed_at,
                    .notes = input.notes,
                    .source_reference = "",
                };

                item.status_history = new_history;
            }

            item.status = input.status;
            item.notes = input.notes;
            item.updated_at = changed_at;

            try save(io, allocator, store);
            return std.json.Stringify.valueAlloc(allocator, item.*, .{});
        }
    }

    return error.ResearchNotFound;
}

pub fn getResearchHistory(
    io: std.Io,
    allocator: std.mem.Allocator,
    research_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);

    for (store.research) |item| {
        if (std.mem.eql(u8, item.id, research_id)) {
            return std.json.Stringify.valueAlloc(
                allocator,
                item.status_history,
                .{},
            );
        }
    }

    return error.ResearchNotFound;
}

pub fn searchResearchByDefendant(
    io: std.Io,
    allocator: std.mem.Allocator,
    defendant_id: []const u8,
) ![]u8 {
    const store = try load(io, allocator);
    var selected = std.array_list.Managed(Research).init(allocator);

    for (store.research) |item| {
        if (std.mem.eql(u8, item.defendant_id, defendant_id)) {
            try selected.append(item);
        }
    }

    return std.json.Stringify.valueAlloc(
        allocator,
        selected.items,
        .{},
    );
}

pub fn searchResearchByDefendantBody(
    io: std.Io,
    allocator: std.mem.Allocator,
    body: []const u8,
) ![]u8 {
    const Input = struct {
        defendant_id: []const u8 = "",
    };

    const input = try std.json.parseFromSliceLeaky(
        Input,
        allocator,
        body,
        .{},
    );

    if (input.defendant_id.len == 0)
        return error.MissingRequiredField;

    return searchResearchByDefendant(
        io,
        allocator,
        input.defendant_id,
    );
}
