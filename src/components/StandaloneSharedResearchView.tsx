import React, { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import type { ResearchReportRecord } from '../types/research';
import { getResearchReportById } from '../services/researchService';
import { ResearchReportViewer } from './ResearchReportViewer';

interface StandaloneSharedResearchViewProps {
  reportId: string;
}

export const StandaloneSharedResearchView: React.FC<StandaloneSharedResearchViewProps> = ({
  reportId,
}) => {
  const [report, setReport] = useState<ResearchReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const fetched = await getResearchReportById(reportId);
        if (!active) return;
        if (!fetched) {
          setErrorMsg('Tafiti hii haipo, imefutwa, au imefungwa kuwa binafsi.');
        } else {
          setReport(fetched);
          document.title = `${fetched.title} — Malosha Research`;
        }
      } catch {
        if (!active) return;
        setErrorMsg('Tafiti hii ni binafsi au huna ruhusa ya kuisoma kupitia link hii.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [reportId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-6 text-slate-600">
        <Loader2 className="w-8 h-8 animate-spin text-teal-700 mb-3" />
        <p className="text-sm font-semibold">Inapakia ripoti ya utafiti...</p>
      </div>
    );
  }

  if (errorMsg || !report) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-7 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">Ripoti Haipatikani</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {errorMsg || 'Link hii ya utafiti haipo au imefungwa na mmiliki wake.'}
          </p>
        </div>
      </div>
    );
  }

  return <ResearchReportViewer report={report} isStandalone />;
};
