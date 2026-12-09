import { useCallback, useEffect, useState } from 'react';
import { useRepository } from '../app/repository';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import PageHeader from '../components/PageHeader';
import { useI18n } from '../lib/i18n';
import type { AuditLogEntry } from '../lib/types';

export default function AuditLogs() {
  const repo = useRepository();
  const { t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const entries = await repo.listAuditLogs(100);
      setLogs(entries);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <>
        <PageHeader
          title={t('কার্যকলাপ লগ', 'Activity log')}
          backTo="/more"
        />
        <div className="mt-4 w-full space-y-3">
          <div className="skeleton h-16 w-full rounded-card" />
          <div className="skeleton h-16 w-full rounded-card" />
          <div className="skeleton h-16 w-full rounded-card" />
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader
          title={t('কার্যকলাপ লগ', 'Activity log')}
          backTo="/more"
        />
        <div className="mt-4 w-full">
          <ErrorState {...loadErrorCopy(t)} onRetry={() => void load()} />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('কার্যকলাপ লগ', 'Activity log')}
        subtitle={t(
          'এই প্রপার্টির বিল, পেমেন্ট ও টিম পরিবর্তনের রেকর্ড',
          'Record of bills, payments, and team changes on this property',
        )}
        backTo="/more"
      />

      <div className="mt-4 w-full">
        {logs.length === 0 ? (
          <EmptyState
            title={t('কোনো কার্যকলাপ লগ নেই', 'No activity logs yet')}
            caption={t(
              'বিল তৈরি, পেমেন্ট বা টিম পরিবর্তন করলে এখানে রেকর্ড দেখা যাবে।',
              'Actions such as calculating bills, recording payments, or team changes will appear here.',
            )}
          />
        ) : (
          <div className="divide-y divide-border rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
            {logs.map((entry) => {
              const datePart = entry.createdAt.slice(0, 10);
              const timePart = entry.createdAt.slice(11, 16);
              const hasDetail = Object.keys(entry.detail).length > 0;

              return (
                <div key={entry.id} className="space-y-1 px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#8CC3DD] bg-[#EDF7FC] px-2.5 py-0.5 text-xs font-semibold text-[#0B6992]">
                        {entry.action}
                      </span>
                      <span className="text-xs font-medium text-ink">
                        {entry.entityType}
                        {entry.entityId ? ` · ${entry.entityId}` : ''}
                      </span>
                    </div>
                    <span className="text-xs text-ink-faint tabular-nums">
                      {datePart ? fmt.date(datePart) : '—'}{' '}
                      {timePart ? fmt.digits(timePart) : ''}
                    </span>
                  </div>
                  {hasDetail ? (
                    <p className="break-all font-mono text-xs text-ink-muted">
                      {JSON.stringify(entry.detail)}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
