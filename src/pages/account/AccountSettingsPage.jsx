import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Trash2 } from 'lucide-react';
import { ROLES_META } from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NotificationPreferences } from '../community/CommunityPages';
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
} from '../../components/ui/Primitives';

export function AccountSettingsPage() {
  const { user, backendStatus, updateProfile, deleteAccount, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [privacyLevel, setPrivacyLevel] = useState(user?.privacyLevel || 'private');
  const [targetExamDate, setTargetExamDate] = useState(user?.targetExamDate || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        privacyLevel,
        targetExamDate,
      });
      setNotice('Account settings updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setError('');
    setDeleting(true);
    try {
      await deleteAccount(confirmEmail);
      setDeleteModalOpen(false);
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--crow-border)] pb-4">
        <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
          Account Settings & Privacy
        </h1>
        <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
          Manage your profile, roles, theme, active session, and account lifecycle.
        </p>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      {backendStatus.isLiveBackend && <Card><NotificationPreferences />
        <Link to="/platform/moderation" className="text-sm underline">Staff moderation workspace</Link>
      </Card>}

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
            Profile & Privacy
          </h2>
          <Link to="/onboarding?edit=1" className="text-xs text-[var(--crow-accent-lavender)] hover:underline">
            Edit Exam & Subject Onboarding
          </Link>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="settings-name"
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              id="settings-email"
              label="Registered Email"
              value={user?.email || ''}
              disabled
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="settings-privacy"
              label="Student Privacy Preference"
              value={privacyLevel}
              onChange={(e) => setPrivacyLevel(e.target.value)}
              options={[
                { value: 'private', label: 'Private' },
                { value: 'selective', label: 'Selective' },
                { value: 'public', label: 'Public' },
              ]}
            />
            <Input
              id="settings-exam-date"
              label="Target Exam Date"
              type="date"
              value={targetExamDate}
              onChange={(e) => setTargetExamDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving} size="sm">
              Save Changes
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
          <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
            Active Roles & Session
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(user?.roles || ['student']).map((r) => (
            <Badge key={r} tone="accent">
              {ROLES_META[r]?.label || r}
            </Badge>
          ))}
        </div>
        <p className="text-xs text-[var(--crow-text-secondary)]">
          Backend adapter: <strong>{backendStatus.label}</strong>
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--crow-border)]">
          <Select
            id="settings-theme"
            label="Workspace Theme"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            options={[
              { value: 'dark', label: 'Dark Theme (#0D1018)' },
              { value: 'light', label: 'Accessible Light Theme' },
            ]}
            className="w-56"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              try {
                await logout();
                navigate('/login');
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            Sign Out of Session
          </Button>
        </div>
      </Card>

      <Card className="border-[var(--crow-error)]/40 space-y-3">
        <h2 className="text-base font-semibold text-[var(--crow-error)]">Delete Account</h2>
        <p className="text-xs text-[var(--crow-text-secondary)]">
            {backendStatus.isLiveBackend
              ? 'Request deletion and suspend access immediately. Records remain pending administrative review. No automatic purge is scheduled.'
              : 'Remove this fictional account and its preparation records from local development storage.'}
        </p>
        <Button variant="danger" size="sm" onClick={() => setDeleteModalOpen(true)}>
          <Trash2 className="h-3.5 w-3.5" />
            {backendStatus.isLiveBackend ? 'Request account deletion' : 'Delete My Account'}
        </Button>
      </Card>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
                {backendStatus.isLiveBackend ? 'Confirm deletion request' : 'Confirm local deletion'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--crow-text-secondary)]">
            Type your exact email address (<strong>{user?.email}</strong>) to confirm account deletion.
          </p>
          <Input
            id="delete-confirm-email"
            label="Account Email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            placeholder={user?.email}
          />
        </div>
      </Modal>
    </div>
  );
}
