using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Adhd.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddFollowUpStepNotes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_note_kind",
                table: "user_notes");

            migrationBuilder.AddCheckConstraint(
                name: "CK_note_kind",
                table: "user_notes",
                sql: "\"Kind\" IN ('Task','Distraction','NextStep','Daily','General','FollowUpStep') AND (\"Kind\" NOT IN ('Task','NextStep','FollowUpStep') OR \"TaskId\" IS NOT NULL) AND ((\"Kind\"='Daily')=(\"LocalDate\" IS NOT NULL))");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_note_kind",
                table: "user_notes");

            // Geri almada sonraki adım notları aynı görev bağını koruyan görev notlarına dönüşür.
            migrationBuilder.Sql("UPDATE user_notes SET \"Kind\" = 'Task' WHERE \"Kind\" = 'FollowUpStep';");

            migrationBuilder.AddCheckConstraint(
                name: "CK_note_kind",
                table: "user_notes",
                sql: "\"Kind\" IN ('Task','Distraction','NextStep','Daily','General') AND (\"Kind\" NOT IN ('Task','NextStep') OR \"TaskId\" IS NOT NULL) AND ((\"Kind\"='Daily')=(\"LocalDate\" IS NOT NULL))");
        }
    }
}
