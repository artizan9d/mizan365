import { Navigate } from 'react-router-dom';
import { Settings2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { isPlatformOwnerEmail } from '@/lib/platform';
import { AnnouncementAdminCard } from '@/components/AnnouncementAdminCard';

/** Owner-only platform settings (pop-up announcement management, etc.). */
export default function PlatformSettingsPage() {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <p className="text-[13px] text-muted-foreground">{t('settings.checkingLogin')}</p>
    );
  }
  if (!isPlatformOwnerEmail(user?.email)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Settings2 className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('platformSettings.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {t('platformSettings.subtitle')}
          </p>
        </div>
      </div>

      <AnnouncementAdminCard />
    </div>
  );
}
