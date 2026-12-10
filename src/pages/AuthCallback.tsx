import { useEffect } from 'react';

export default function AuthCallback() {
  useEffect(() => {
    // Google Identity Services completes sign-in in a popup, so there is
    // nothing to process on a redirect callback — return to the app.
    window.location.replace('/');
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Processing authentication...</p>
      </div>
    </div>
  );
}
