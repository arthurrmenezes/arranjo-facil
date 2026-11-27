using ArranjoFacil.API.Data;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Preenche o texto de busca das músicas e playlists que já existiam antes da migração AddSearchText.
/// Roda ao iniciar a API e só mexe em quem ainda está sem texto; depois disso não encontra nada para fazer.
/// </summary>
public static class SearchBackfill
{
    // Se por algum motivo o texto sair vazio, guarda um espaço: assim a linha não volta a ser escolhida e o laço termina
    private static string NotEmpty(string text) => text.Length == 0 ? " " : text;

    public static async Task RunAsync(ApplicationDbContext db)
    {
        while (true)
        {
            var batch = await db.Musics.Where(m => m.SearchText == "").Take(100).ToListAsync();
            if (batch.Count == 0) break;
            foreach (var m in batch) m.SearchText = NotEmpty(SearchIndex.ForMusic(m));
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
        }

        while (true)
        {
            var batch = await db.Playlists.Where(p => p.SearchText == "").Take(200).ToListAsync();
            if (batch.Count == 0) break;
            foreach (var p in batch) p.SearchText = NotEmpty(SearchIndex.ForPlaylist(p));
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
        }
    }
}
