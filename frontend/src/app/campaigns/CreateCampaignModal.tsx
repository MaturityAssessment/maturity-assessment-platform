"use client";

import { useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import CampaignProfileEditor, { type CampaignProfileSelection } from "./CampaignProfileEditor";
import { Modal } from "@/components";
import type {
  CreateCampaignRequest,
  MaturityModelSummary,
  MaturityModel,
} from "@/api/types";
import {
  parseParticipantEmails,
  toCampaignEndIso,
  toLocalDateTimeInput,
} from "./campaignForm";

interface CreateCampaignModalProps {
  isOpen: boolean;
  models: MaturityModelSummary[];
  onClose: () => void;
  onSubmit: (request: CreateCampaignRequest) => Promise<void>;
}

export default function CreateCampaignModal({
  isOpen,
  models,
  onClose,
  onSubmit,
}: CreateCampaignModalProps) {
  const defaultEnd = useMemo(
    () => toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000)),
    []
  );
  const [name, setName] = useState("");
  const [endsAt, setEndsAt] = useState(defaultEnd);
  const [maturityModelId, setMaturityModelId] = useState(
    models[0]?.id?.toString() ?? ""
  );
  const [profile, setProfile] = useState<CampaignProfileSelection>(null);
  const [model, setModel] = useState<MaturityModel | null>(null);
  useEffect(() => { let active = true; if (maturityModelId) void apiClient.get<MaturityModel>(`/api/v1/maturity-model/${maturityModelId}`).then(r => { if (active) setModel(r.data); }).catch(() => { if (active) setError("Could not load model profile options."); }); return () => { active = false; }; }, [maturityModelId]);
  const [mode, setMode] = useState<"INDIVIDUAL" | "SHARED_ORGANIZATION">("INDIVIDUAL");
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [organizationIds, setOrganizationIds] = useState<number[]>([]);
  const [preview, setPreview] = useState(false);
  useEffect(() => { if (isOpen) void apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations").then(r => setOrganizations(r.data)).catch(() => setError("Could not load organizations.")); }, [isOpen]);
  const [participantInput, setParticipantInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsed = parseParticipantEmails(participantInput);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const endInstant = toCampaignEndIso(endsAt);
    const selectedModelId = Number(maturityModelId);

    if (!name.trim()) {
      setError("Campaign name is required.");
      return;
    }
    if (!Number.isInteger(selectedModelId) || selectedModelId <= 0) {
      setError("Select an active maturity model.");
      return;
    }
    if (!endInstant || Date.parse(endInstant) <= Date.now()) {
      setError("Campaign end date must be in the future.");
      return;
    }
    if (mode === "INDIVIDUAL" && parsed.invalidEmails.length > 0) {
      setError(`Invalid email: ${parsed.invalidEmails[0]}`);
      return;
    }
    if (mode === "INDIVIDUAL" && parsed.duplicateEmails.length > 0) {
      setError(`Duplicate email: ${parsed.duplicateEmails[0]}`);
      return;
    }
    if (mode === "INDIVIDUAL" && parsed.emails.length === 0) {
      setError("Add at least one participant email.");
      return;
    }
    if (parsed.emails.length > 1_000 || organizationIds.length > 1_000) {
      setError("A campaign can contain at most 1,000 participants.");
      return;
    }

    if (mode === "SHARED_ORGANIZATION" && organizationIds.length === 0) { setError("Choose at least one organization."); return; }
    if (!preview) { setPreview(true); return; }
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        endsAt: endInstant,
        maturityModelId: selectedModelId,
        mode,
        profile,
        participantEmails: mode === "INDIVIDUAL" ? parsed.emails : [],
        organizationIds: mode === "SHARED_ORGANIZATION" ? organizationIds : [],
      });
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Could not create the campaign."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create campaign"
      maxWidth="xl"
      closeButtonDisabled={submitting}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="campaign-name" className="mb-1 block text-sm font-medium text-slate-700">
            Name
          </label>
          <input
            id="campaign-name"
            value={name}
            onChange={(event) => { setName(event.target.value); setPreview(false); }}
            maxLength={150}
            disabled={submitting}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            placeholder="2026 Security maturity assessment"
          />
        </div>

        <div>
          <label htmlFor="campaign-model" className="mb-1 block text-sm font-medium text-slate-700">
            Maturity model
          </label>
          <select
            id="campaign-model"
            value={maturityModelId}
            onChange={(event) => { setMaturityModelId(event.target.value); setProfile(null); setModel(null); setPreview(false); }}
            disabled={submitting || models.length === 0}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          >
            {models.length === 0 && <option value="">No active models available</option>}
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} · v{model.version ?? 1}
                {model.domainName ? ` · ${model.domainName}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="campaign-end" className="mb-1 block text-sm font-medium text-slate-700">
            End date and time
          </label>
          <input
            id="campaign-end"
            type="datetime-local"
            value={endsAt}
            onChange={(event) => { setEndsAt(event.target.value); setPreview(false); }}
            min={toLocalDateTimeInput(new Date())}
            disabled={submitting}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        <label className="grid gap-1 text-sm font-medium text-slate-700">Campaign mode
          <select className="rounded-md border p-2" value={mode} disabled={submitting} onChange={e => { setMode(e.target.value as typeof mode); setPreview(false); }}>
            <option value="INDIVIDUAL">Individual — one fresh assessment per person</option>
            <option value="SHARED_ORGANIZATION">Shared organization — one fresh assessment per organization</option>
          </select>
        </label>
        {mode === "INDIVIDUAL" ? <>        <div>
          <label htmlFor="campaign-participants" className="mb-1 block text-sm font-medium text-slate-700">
            Participant emails
          </label>
          <textarea
            id="campaign-participants"
            value={participantInput}
            onChange={(event) => { setParticipantInput(event.target.value); setPreview(false); }}
            disabled={submitting}
            rows={7}
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            placeholder={"alice@example.com\nbob@example.com"}
          />
          <p className="mt-1 text-xs text-slate-500">
            Enter one address per line, or separate addresses with commas.
          </p>
        </div>
</> : <fieldset><legend className="mb-2 text-sm font-medium">Participating organizations</legend><div className="max-h-52 overflow-y-auto rounded border p-3">{organizations.map(o => <label className="flex gap-2 py-1 text-sm" key={o.id}><input type="checkbox" disabled={submitting} checked={organizationIds.includes(o.id)} onChange={e => { setOrganizationIds(ids => e.target.checked ? [...ids, o.id] : ids.filter(id => id !== o.id)); setPreview(false); }} />{o.name}</label>)}</div><p className="mt-2 text-xs text-slate-600">Each organization administrator accepts before work starts and controls its collaborators and submission.</p></fieldset>}
        <CampaignProfileEditor model={model} value={profile} onChange={value => { setProfile(value); setPreview(false); }} disabled={submitting} />
        {preview && <div className="rounded border border-indigo-200 bg-indigo-50 p-3 text-sm" role="status"><strong>Assignment preview · {mode === "INDIVIDUAL" ? parsed.emails.length : organizationIds.length} requested assessments</strong><ul className="mt-2 max-h-40 overflow-y-auto">{(mode === "INDIVIDUAL" ? parsed.emails : organizations.filter(o => organizationIds.includes(o.id)).map(o => o.name)).map(target => <li key={target}>{target}</li>)}</ul><p className="mt-2">Model version and mode are fixed after creation. All assessments start fresh.</p></div>}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || models.length === 0}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Creating..." : preview ? "Create campaign and send invitations" : "Review assignments"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
