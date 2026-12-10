import React, { useEffect, useState } from 'react';
import { Link, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { isPlatformOwnerEmail, platformApi } from '@/lib/platform';
import { Button } from '@/components/ui/button';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield, User } from 'lucide-react';

interface ProtectedAdminRouteProps {
  children?: React.ReactNode;
}

const ProtectedAdminRoute: React.FC<ProtectedAdminRouteProps> = ({
  children,
}) => {
  const { user, loading, isAdmin } = useAuth();
  const [isOwner, setIsOwner] = useState<boolean | null>(null);

  // Verify the platform owner against the server so a real owner is never blocked.
  useEffect(() => {
    let alive = true;
    if (!user) {
      setIsOwner(null);
      return;
    }
    const emailOwner = isPlatformOwnerEmail(user.email);
    platformApi
      .identity()
      .then((identity) => {
        if (alive) setIsOwner(Boolean(identity?.is_owner) || emailOwner);
      })
      .catch(() => {
        if (alive) setIsOwner(emailOwner);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  // Wait until the server answers before deciding, so the real owner is never blocked.
  if (loading || (user && isOwner === null)) {
    return <Verifying label="جاري التحقق من الصلاحيات..." />;
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  // Owner (confirmed by the server or by the owner email) or an admin role may enter.
  if (isAdmin || isOwner === true || isPlatformOwnerEmail(user.email)) {
    return <>{children ?? <Outlet />}</>;
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <Shield className="h-8 w-8 text-destructive" />
          </div>
          <CardTitle className="text-xl text-foreground">صلاحيات غير كافية</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-[13.5px] leading-7 text-muted-foreground">
            هذه الصفحة مخصّصة لإدارة المنصة فقط. الحساب الحالي لا يملك صلاحية المالك.
          </p>
          <div className="rounded-lg bg-secondary p-3">
            <div className="flex items-center justify-center gap-2 text-sm">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="text-foreground" dir="ltr">
                {user.email}
              </span>
            </div>
          </div>
          <div className="space-y-3">
            <Button asChild className="w-full">
              <Link to="/">العودة إلى الصفحة الرئيسية</Link>
            </Button>
            <GoogleSignInButton className="w-full" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

const Verifying: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex min-h-[70vh] items-center justify-center">
    <div className="text-center">
      <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
      <p className="text-muted-foreground">{label}</p>
    </div>
  </div>
);

export default ProtectedAdminRoute;
