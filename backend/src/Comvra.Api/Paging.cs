using Microsoft.EntityFrameworkCore;

namespace Comvra.Api;

internal sealed record PageResponse<T>(List<T> Items, int TotalCount, int Page);

internal static class Paging
{
    public const int MaxPageSize = 100;

    /// <summary>The number of the page that has the id, or null if the id isn't in the list.</summary>
    public static async Task<int?> FindPageAsync(this IQueryable<int> sortedIds, int id, int pageSize)
    {
        var index = (await sortedIds.ToListAsync()).IndexOf(id);
        return index < 0 ? null : index / pageSize + 1;
    }

    /// <summary>
    /// Reads one page of a query, which must be sorted by something unique. It doesn't stop when the
    /// browser cancels the request: that is an everyday event here, the queries are short, and the
    /// exception would make Visual Studio pause each time.
    /// </summary>
    public static async Task<PageResponse<T>> ReadPageAsync<T>(
        this IQueryable<T> query, int page, int pageSize)
    {
        // In 32 bits, a large page would give a negative number, which PostgreSQL rejects.
        var skip = (int)Math.Min((page - 1L) * pageSize, int.MaxValue);
        var totalCount = await query.CountAsync();
        var items = await query.Skip(skip).Take(pageSize).ToListAsync();
        return new(items, totalCount, page);
    }
}
