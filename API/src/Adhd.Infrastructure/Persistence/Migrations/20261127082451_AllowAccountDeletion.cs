using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Adhd.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AllowAccountDeletion : Migration
    {
        // Rutin tanımı geçmişi değiştirilemez kalır. Tek istisna hesap silme: işlem içi navortal.deleting_user
        // ayarı satırın sahibiyle aynıysa DELETE'e izin verilir. UPDATE her durumda reddedilir.
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION protect_recurrence_definition() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF TG_OP = 'DELETE' THEN
                        IF current_setting('navortal.deleting_user', true) = OLD."UserId"::text THEN
                            RETURN OLD;
                        END IF;
                    END IF;
                    RAISE EXCEPTION 'recurrence definition history is immutable';
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION protect_recurrence_definition() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'recurrence definition history is immutable'; END $$;
                """);
        }
    }
}
