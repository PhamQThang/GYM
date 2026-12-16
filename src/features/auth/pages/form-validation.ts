export function validateEmail(email: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ? null
    : 'Vui lòng nhập địa chỉ email hợp lệ.';
}

export function validateNewPassword(
  password: string,
  confirmation: string
): string | null {
  if (password.length < 8) return 'Mật khẩu mới cần ít nhất 8 ký tự.';
  if (password !== confirmation) return 'Hai mật khẩu chưa trùng khớp.';
  return null;
}

export function validateSignUp(
  fullName: string,
  email: string,
  password: string,
  confirmation: string
): {
  field: 'fullName' | 'email' | 'password' | 'confirmation';
  message: string;
} | null {
  if (!fullName.trim())
    return { field: 'fullName', message: 'Vui lòng nhập họ và tên.' };
  const emailError = validateEmail(email);
  if (emailError) return { field: 'email', message: emailError };
  const passwordError = validateNewPassword(password, confirmation);
  if (passwordError)
    return {
      field: password.length < 8 ? 'password' : 'confirmation',
      message: passwordError
    };
  return null;
}

/** Never render raw provider messages: these can contain URLs or account details. */
export function authActionError(error: unknown): string {
  const code = error instanceof Error ? error.message.toLowerCase() : '';
  if (code.includes('invalid login') || code.includes('invalid_credentials'))
    return 'Email hoặc mật khẩu không đúng.';
  if (
    code.includes('email not confirmed') ||
    code.includes('email_not_confirmed')
  )
    return 'Hãy xác minh email trước khi tiếp tục.';
  if (code.includes('rate') || code.includes('too many'))
    return 'Bạn đã thử nhiều lần. Vui lòng đợi một lát rồi thử lại.';
  if (code.includes('weak password') || code.includes('weak_password'))
    return 'Mật khẩu chưa đáp ứng yêu cầu. Hãy chọn mật khẩu mạnh hơn.';
  if (code.includes('same password') || code.includes('same_password'))
    return 'Hãy chọn mật khẩu khác mật khẩu hiện tại.';
  if (code.includes('fetch') || code.includes('network'))
    return 'Không thể kết nối. Hãy kiểm tra mạng rồi thử lại.';
  return 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.';
}
