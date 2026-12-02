using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArranjoFacil.API.Migrations
{
    /// <inheritdoc />
    public partial class AddCapoBpmReference : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Bpm",
                table: "Musics",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Capo",
                table: "Musics",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceUrl",
                table: "Musics",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Bpm",
                table: "Musics");

            migrationBuilder.DropColumn(
                name: "Capo",
                table: "Musics");

            migrationBuilder.DropColumn(
                name: "ReferenceUrl",
                table: "Musics");
        }
    }
}
