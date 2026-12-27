using Microsoft.EntityFrameworkCore;

namespace Convra.Api;

internal sealed record PageResponse<T>(List<T> Items, int TotalCount);

internal static class Paging
{
    public const int MaxPageSize = 100;

    /// <summary>Reads one page of a query, which must be sorted by something unique.</summary>
    public static async Task<PageResponse<T>> ReadPageAsync<T>(
        this IQueryable<T> query, int page, int pageSize, CancellationToken cancellationToken)
    {
        // In 32 bits, a large page would give a negative number, which PostgreSQL rejects.
        var skip = (int)Math.Min((page - 1L) * pageSize, int.MaxValue);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query.Skip(skip).Take(pageSize).ToListAsync(cancellationToken);
        return new(items, totalCount);
    }
}
