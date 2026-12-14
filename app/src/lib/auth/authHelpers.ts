export const ERROR_MESSAGES = {
  'Invalid login credentials': 'Incorrect email or password. Please try again.',
  'Email not confirmed': 'Please verify your email before signing in.',
  'User already registered': 'An account with this email already exists.',
  'Password should be at least 6 characters': 'Password must be at least 6 characters long.',
  'Unable to validate email address: invalid format': 'Please enter a valid email address.',
  'Email rate limit exceeded': 'Too many attempts. Please wait a few minutes.',
  'For security purposes, you can only request this once every 60 seconds':
    'Please wait 60 seconds before trying again.',
  'OAuth error': 'Unable to connect to the authentication provider. Please try again.',
  'Popup closed': 'Sign-in was cancelled. Please try again.',
  'Network error':
    'Could not reach authentication services. Try again; if you are on localhost this can be CORS or a temporary outage, not necessarily your Wi-Fi.',
};

export const translateError = (error) => {
  if (!error) return null;
  const message = error.message || error.toString();

  // Check for exact matches first
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message];

  // Check for partial matches
  for (const [key, value] of Object.entries(ERROR_MESSAGES)) {
    if (message.toLowerCase().includes(key.toLowerCase())) return value;
  }

  // Network-related errors
  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('Failed to fetch')
  ) {
    return ERROR_MESSAGES['Network error'];
  }

  // Default fallback with sanitization (remove technical details)
  return message.includes('AuthApiError') ? 'Authentication failed. Please try again.' : message;
};

export const isObfuscatedExistingUserSignUp = (result) => {
  const payload = result?.data || result || {};
  const user = payload?.user || null;
  const identities = user?.identities;

  return Boolean(user && Array.isArray(identities) && identities.length === 0 && !payload?.session);
};

export const withRetry = async (fn, maxRetries = 3, baseDelay = 1000) => {
  let lastError;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isRetryable =
        error.message?.includes('fetch') ||
        error.message?.includes('network') ||
        error.status === 503 ||
        error.status === 429;

      if (!isRetryable || attempt === maxRetries - 1) throw error;

      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
};
