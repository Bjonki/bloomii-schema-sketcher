import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Card, Select } from "@/components/ui";
import {
  CALIBRATION_STATUSES,
  CALIBRATION_STATUS_LABEL,
  SENSOR_TYPE_LABEL,
  SIGNAL_READINESS,
  SIGNAL_READINESS_LABEL,
  SIGNAL_READINESS_TONE,
  computeAllSensorTrust,
  type CalibrationStatus,
  type SignalReadiness,
} from "@/lib/sensorQuality";

export function SensorTrustDashboard() {
  const procedures = useProjectStore((s) => s.calibrationProcedures);
  const rules = useProjectStore((s) => s.dataQualityRules);
  const trustStates = useProjectStore((s) => s.sensorTrustStates);
  const updateSensorTrust = useProjectStore((s) => s.updateSensorTrust);

  const trust = computeAllSensorTrust(procedures, rules, trustStates);

  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
      {trust.map((t) => (
        <Card key={t.sensorType} className="p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold text-slate-800">{SENSOR_TYPE_LABEL[t.sensorType]}</div>
            <Badge tone={SIGNAL_READINESS_TONE[t.readiness]}>{SIGNAL_READINESS_LABEL[t.readiness]}</Badge>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-center text-[11px]">
            <div className="rounded bg-greenhouse-50 p-1.5"><div className="text-base font-bold text-slate-800">{t.procedureCount}</div><div className="text-slate-500">Procedures</div></div>
            <div className="rounded bg-greenhouse-50 p-1.5"><div className="text-base font-bold text-slate-800">{t.ruleCount}</div><div className="text-slate-500">Rules</div></div>
            <div className="rounded bg-greenhouse-50 p-1.5"><div className="text-base font-bold text-slate-800">{t.linkedTestIds.length}</div><div className="text-slate-500">Tests</div></div>
            <div className="rounded bg-greenhouse-50 p-1.5"><div className="text-base font-bold text-slate-800">{t.linkedFmeaIds.length}</div><div className="text-slate-500">FMEA</div></div>
          </div>
          <div className="mt-2 space-y-1.5">
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-slate-400">Readiness</span>
              <Select value={t.readiness} onChange={(v) => updateSensorTrust(t.sensorType, { readiness: v as SignalReadiness })} options={SIGNAL_READINESS.map((r) => ({ value: r, label: SIGNAL_READINESS_LABEL[r] }))} />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-slate-400">Calibration status</span>
              <Select value={t.calibrationStatus} onChange={(v) => updateSensorTrust(t.sensorType, { calibrationStatus: v as CalibrationStatus })} options={CALIBRATION_STATUSES.map((c) => ({ value: c, label: CALIBRATION_STATUS_LABEL[c] }))} />
            </label>
          </div>
          {!t.hasCalibration && <p className="mt-1.5 text-[11px] text-red-600">No calibration procedure yet.</p>}
        </Card>
      ))}
    </div>
  );
}
