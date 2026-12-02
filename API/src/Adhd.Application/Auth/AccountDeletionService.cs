using Adhd.Application.Common;

namespace Adhd.Application.Auth;

public interface IAccountDeletionStore
{
    // Parola özeti veya oturum doğrulamadan sonra değiştiyse hiçbir şey silmeden null döner.
    Task<DeletedAccount?> DeleteAsync(Guid userId, Guid sessionId, string passwordHash, CancellationToken ct);
}
// Veritabanı dışında kalan temizlik için silinen hesabın fotoğraf kimliği.
public sealed record DeletedAccount(Guid? ProfilePhotoId);
// OrphanedPhotoId doluysa hesap silindi ama fotoğraf dosyası sağlayıcıda kaldı.
public sealed record AccountDeletionResult(Guid? OrphanedPhotoId);

public sealed class AccountDeletionService(IUserStore users, IPasswordService passwords, IAccountDeletionStore store, IProfilePhotos photos)
{
    public async Task<AccountDeletionResult> DeleteAsync(Guid userId, Guid sessionId, Guid expectedUserId, string password, CancellationToken ct)
    {
        if (userId != expectedUserId)
            throw new UseCaseException(ErrorKind.Conflict, "account_changed", "Hesap değişti. Hesap ayarlarını yeniden aç.");
        var user = await users.FindByIdAsync(userId, ct)
            ?? throw new UseCaseException(ErrorKind.Unauthenticated, "unauthorized", "Yeniden giriş yap.");
        if (user.PasswordHash is null)
            throw new UseCaseException(ErrorKind.Conflict, "password_required", "Hesabını silmeden önce bir parola oluştur.");
        if (!passwords.Verify(user, password))
            throw new UseCaseException(ErrorKind.Validation, "current_password_invalid", "Parolan doğru değil.");
        var deleted = await store.DeleteAsync(userId, sessionId, user.PasswordHash, ct)
            ?? throw new UseCaseException(ErrorKind.Conflict, "credentials_changed", "Parolan veya oturumun değişti. Yeniden giriş yap.");
        if (deleted.ProfilePhotoId is not { } photo) return new((Guid?)null);
        try
        {
            // Hesap artık yok. İstek iptal edilse de dosya temizliği denensin.
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            await photos.DeleteAsync(userId, photo, timeout.Token);
            return new((Guid?)null);
        }
        catch { return new(photo); }
    }
}
