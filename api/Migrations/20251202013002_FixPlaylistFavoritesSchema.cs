using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArranjoFacil.API.Migrations
{
    /// <inheritdoc />
    public partial class FixPlaylistFavoritesSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Favorites",
                table: "Playlists",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "UserPlaylistFavorites",
                columns: table => new
                {
                    FavoritePlaylistsId = table.Column<Guid>(type: "uuid", nullable: false),
                    FavoritedById = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserPlaylistFavorites", x => new { x.FavoritePlaylistsId, x.FavoritedById });
                    table.ForeignKey(
                        name: "FK_UserPlaylistFavorites_AspNetUsers_FavoritedById",
                        column: x => x.FavoritedById,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_UserPlaylistFavorites_Playlists_FavoritePlaylistsId",
                        column: x => x.FavoritePlaylistsId,
                        principalTable: "Playlists",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_UserPlaylistFavorites_FavoritedById",
                table: "UserPlaylistFavorites",
                column: "FavoritedById");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "UserPlaylistFavorites");

            migrationBuilder.DropColumn(
                name: "Favorites",
                table: "Playlists");
        }
    }
}
