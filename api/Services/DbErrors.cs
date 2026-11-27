using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ArranjoFacil.API.Services;

public static class DbErrors
{
    /// <summary>Conflito de corrida: chave única violada OU uma linha que outro pedido já apagou/mudou.</summary>
    public static bool IsRaceConflict(DbUpdateException ex) => ex is DbUpdateConcurrencyException || IsUniqueViolation(ex);

    /// <summary>
    /// A gravação falhou porque o registro já existe (chave única). Acontece quando dois pedidos iguais chegam juntos:
    /// o segundo não deve virar erro 500, e sim devolver o estado que o primeiro deixou.
    /// </summary>
    public static bool IsUniqueViolation(DbUpdateException ex)
    {
        for (var inner = ex.InnerException; inner != null; inner = inner.InnerException)
        {
            if (inner is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation }) return true;
            // SQLite (usado só nos testes): "UNIQUE constraint failed"
            if (inner.GetType().Name == "SqliteException" && inner.Message.Contains("UNIQUE", StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }
}

/// <summary>Limites de paginação: evita deslocamentos negativos ou estourados (o PostgreSQL recusa e vira erro 500).</summary>
public static class Paging
{
    public const int MaxPage = 100_000;

    public static int ClampPage(int page) => Math.Clamp(page, 1, MaxPage);

    /// <summary>Quantas linhas pular. Com a página limitada e até 200 por página, o resultado nunca estoura.</summary>
    public static int Skip(int page, int limit) => (int)Math.Min((long)(ClampPage(page) - 1) * Math.Max(limit, 0), int.MaxValue);
}
