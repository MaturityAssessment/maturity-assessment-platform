"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { adminErrorKey } from "@/i18n/adminErrors";
import type { RequestErrorKey } from "@/i18n/requestError";
import { deletionCandidates, executeDeletion, previewDeletion, type DeletionCandidate, type DeletionOutcome, type DeletionPreview } from "@/api/accountDeletion";

export default function AccountDeletionModal({ userId, onClose, onDeleted }: {
  userId: number; onClose: () => void; onDeleted: (outcome: DeletionOutcome) => Promise<void>;
}) {
  const t = useTranslations();
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [loading, setLoading] = useState(true), [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [stale, setStale] = useState(false), [confirmed, setConfirmed] = useState(false);
  const [search, setSearch] = useState(""), [candidates, setCandidates] = useState<DeletionCandidate[]>([]);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const [known, setKnown] = useState<Record<number, DeletionCandidate>>({});
  const [candidateError, setCandidateError] = useState(false), [candidatesLoading, setCandidatesLoading] = useState(false);
  const [invalidCampaigns, setInvalidCampaigns] = useState<number[]>([]);
  const retry = useRef<{ body: string; key: string }>();
  async function load() {
    setLoading(true); setError(null); setConfirmed(false);
    try {
      const next = await previewDeletion(userId);
      // Revalidate prior choices independently of the current search/filter.
      const eligible = await Promise.all(Object.entries(selections).map(async ([campaignId, id]) => {
        const candidate = known[id];
        if (!candidate) return null;
        const matches = await deletionCandidates(userId, candidate.email);
        return matches.some(p => p.userId === id) ? [Number(campaignId), id] : null;
      }));
      setSelections(Object.fromEntries(eligible.filter((value): value is number[] => value !== null)
        .filter(([campaignId]) => next.campaignsRequiringReplacement.some(c => c.campaignId === campaignId))));
      setPreview(next); setStale(false); setInvalidCampaigns([]); retry.current = undefined;
    } catch (failure) { setError(adminErrorKey(failure, "delete")); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let live = true;
    setLoading(true); setError(null); setPreview(null); setSelections({}); setConfirmed(false); setStale(false);
    void previewDeletion(userId).then(next => { if (live) setPreview(next); })
      .catch(failure => { if (live) setError(adminErrorKey(failure, "delete")); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [userId]);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setStale(true), Math.max(0, Date.parse(preview.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [preview]);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      setCandidatesLoading(true); setCandidateError(false);
      void deletionCandidates(userId, search).then(people => {
        if (live) { setCandidates(people); setKnown(old => ({ ...old, ...Object.fromEntries(people.map(p => [p.userId, p])) })); }
      }).catch(() => { if (live) setCandidateError(true); }).finally(() => { if (live) setCandidatesLoading(false); });
    }, 200);
    return () => { live = false; clearTimeout(timer); };
  }, [userId, search]);
  const blocked = loading || submitting || stale || !preview || preview.blockers.length > 0 ||
    (preview.closesOrganization && !confirmed) || preview.campaignsRequiringReplacement.some(c => !selections[c.campaignId]) || invalidCampaigns.length > 0;
  async function execute() {
    if (blocked || !preview) return;
    setSubmitting(true); setError(null);
    const body = { previewId: preview.previewId, impactDigest: preview.impactDigest, confirmOrganizationClosure: confirmed,
      replacements: preview.campaignsRequiringReplacement.map(c => ({ campaignId: c.campaignId, managerUserId: selections[c.campaignId] })) };
    const encoded = JSON.stringify(body);
    if (retry.current?.body !== encoded) retry.current = { body: encoded, key: crypto.randomUUID() };
    try { await onDeleted(await executeDeletion(userId, { ...body, operationKey: retry.current.key })); }
    catch (failure) {
      const code = (failure as { response?: { data?: { errorCode?: string } } }).response?.data?.errorCode;
      setError(adminErrorKey(failure, "delete"));
      if (code === "DELETION_REPLACEMENT_INVALID") setInvalidCampaigns((failure as { response?: { data?: { campaignIds?: number[] } } }).response?.data?.campaignIds || []);
      if (code === "DELETION_PREVIEW_STALE") { setStale(true); setConfirmed(false); }
    } finally { setSubmitting(false); }
  }
  return <Modal isOpen onClose={onClose} closeButtonDisabled={submitting} maxWidth="2xl"
    className="max-h-[calc(100dvh-2rem)] overflow-y-auto" title={t(preview?.closesOrganization ? "deletion.closureTitle" : "deletion.title")}
    footer={<div className="flex flex-wrap justify-end gap-3">
      <button type="button" disabled={submitting} onClick={onClose} className="rounded-lg border px-4 py-2 text-sm">{t("common.actions.cancel")}</button>
      {(stale || (!preview && !loading)) && <button type="button" disabled={loading || submitting} onClick={() => void load()}
        className="rounded-lg border px-4 py-2 text-sm">{t("deletion.refresh")}</button>}
      <button type="button" disabled={blocked} onClick={() => void execute()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {submitting ? t("deletion.deleting") : preview?.closesOrganization ? t("deletion.closeAction", { organization: preview.organization.name }) : t("deletion.action")}
      </button>
    </div>}>
    <div className="space-y-5 break-words">
      {loading && <p role="status">{t("deletion.loading")}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{t(`errors.${error}`)}</p>}
      {stale && <p role="alert" className="text-sm text-amber-800">{t("deletion.stale")}</p>}
      {preview && <>
        <p><strong>{preview.target.name || preview.target.email}</strong><br />{preview.target.email}<br />{preview.organization.name}</p>
        <p className="text-sm text-slate-600">{t("deletion.retained", preview.retained)}</p>
        <p className="text-sm text-slate-600">{t("deletion.permanent")}</p>
        {preview.closesOrganization && <>
          <p className="text-sm text-red-800">{t("deletion.closureHelp", { organization: preview.organization.name })}</p>
          <ul aria-label={t("deletion.accounts")} className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3">
            {preview.accountsToDelete.map(a => <li key={a.userId}><strong>{a.name || a.email}</strong><br />{a.email} · {t(`admin.${a.approval === "PENDING" ? "pending" : a.approval === "REJECTED" ? "rejected" : "approved"}`)}</li>)}
          </ul>
        </>}
        {preview.blockers.map(b => <p role="alert" key={b.code} className="text-sm text-red-700">{t(b.code === "DELETION_SELF_FORBIDDEN" ? "deletion.selfBlocked" : "errors.adminDeleteBlocked")}</p>)}
        {preview.campaignsRequiringReplacement.length > 0 && <fieldset className="space-y-3" disabled={submitting || loading}>
          <legend className="font-semibold">{t("deletion.replacements")}</legend>
          <p className="text-sm text-slate-600">{t("deletion.replacementHelp")}</p>
          <label className="block text-sm">{t("deletion.search")}
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} className="mt-1 w-full rounded border p-2" />
          </label>
          {candidatesLoading && <p role="status">{t("deletion.loading")}</p>}
          {candidateError && <p role="alert">{t("deletion.candidateError")}</p>}
          {!candidatesLoading && !candidateError && candidates.length === 0 && <p>{t("deletion.noCandidates")}</p>}
          {preview.campaignsRequiringReplacement.map(c => {
            const selected = known[selections[c.campaignId]];
            const options = selected && !candidates.some(p => p.userId === selected.userId) ? [selected, ...candidates] : candidates;
            return <label key={c.campaignId} className="block text-sm font-medium">{t("deletion.managerFor", { campaign: c.name })}
              <select value={selections[c.campaignId] || ""} onChange={e => { setSelections(old => ({ ...old, [c.campaignId]: Number(e.target.value) })); setInvalidCampaigns(old => old.filter(id => id !== c.campaignId)); }}
                className="mt-1 w-full rounded border p-2">
                <option value="">{t("deletion.selectManager")}</option>
                {options.map(p => <option key={p.userId} value={p.userId}>{p.name || p.email} · {p.email} · {p.organizationName}</option>)}
              </select>
              {invalidCampaigns.includes(c.campaignId) && <span role="alert" className="mt-1 block text-red-700">{t("errors.deletionReplacementInvalid")}</span>}
            </label>;
          })}
        </fieldset>}
        {preview.closesOrganization && <label className="flex items-start gap-3 text-sm font-semibold">
          <input type="checkbox" checked={confirmed} disabled={submitting || loading || stale} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />
          {t("deletion.confirmClosure", { organization: preview.organization.name, count: preview.accountsToDelete.length })}
        </label>}
      </>}
    </div>
  </Modal>;
}
