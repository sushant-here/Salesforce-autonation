import React, { useState } from 'react'
import {
  Upload,
  Download,
  FileSpreadsheet,
  Zap,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Mail,
  Users,
  Sparkles,
  X,
  Table,
  Linkedin,
  Phone,
  AtSign,
  Building,
  User
} from 'lucide-react'
import CategoryBadge from '../components/CategoryBadge'
import ErrorAlert from '../components/ErrorAlert'
import ProgressBar from '../components/ProgressBar'
import * as api from '../services/api'

export default function LeadProcessor() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [currentPhase, setCurrentPhase] = useState(null)
  const [phaseMessage, setPhaseMessage] = useState('')

  // Progress tracking
  const [classificationProgress, setClassificationProgress] = useState({ current: 0, total: 0, referrals: 0 })
  const [extractionProgress, setExtractionProgress] = useState({ current: 0, total: 0 })
  const [enrichmentProgress, setEnrichmentProgress] = useState({ current: 0, total: 0 })

  // Results
  const [classifiedEmails, setClassifiedEmails] = useState([])
  const [enrichedLeads, setEnrichedLeads] = useState([])
  const [summary, setSummary] = useState(null)
  const [showSpreadsheet, setShowSpreadsheet] = useState(false)

  const handleFileUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setLoading(true)
    setError('')
    setCurrentPhase(null)
    setClassifiedEmails([])
    setEnrichedLeads([])
    setSummary(null)
    setClassificationProgress({ current: 0, total: 0, referrals: 0 })
    setExtractionProgress({ current: 0, total: 0 })
    setEnrichmentProgress({ current: 0, total: 0 })

    api.processLeadsStream(file, {
      onPhase: (phase, message, total) => {
        setCurrentPhase(phase)
        setPhaseMessage(message)
        if (phase === 'extraction') {
          setExtractionProgress(prev => ({ ...prev, total }))
        } else if (phase === 'enrichment') {
          setEnrichmentProgress(prev => ({ ...prev, total }))
        }
      },
      onClassified: (result, classified, referralsFound, total) => {
        setClassifiedEmails(prev => [...prev, result])
        setClassificationProgress({ current: classified, total, referrals: referralsFound })
      },
      onExtracted: (sourceCompany, referralsExtracted, extracted, total) => {
        setExtractionProgress({ current: extracted, total })
      },
      onEnriched: (lead, enriched, total) => {
        setEnrichedLeads(prev => [...prev, lead])
        setEnrichmentProgress({ current: enriched, total })
      },
      onComplete: (summary, leads) => {
        setSummary(summary)
        setEnrichedLeads(leads)
        setLoading(false)
        setCurrentPhase('complete')
      },
      onError: (errorMsg) => {
        setError(errorMsg)
        setLoading(false)
      }
    })

    e.target.value = ''
  }

  const handleDownloadCSV = async () => {
    if (enrichedLeads.length === 0) return

    try {
      const response = await api.exportToCSV(enrichedLeads)
      api.downloadBlob(response.data, 'enriched_leads.csv')
    } catch (err) {
      setError('Failed to download CSV')
    }
  }

  const handleDownloadExcel = async () => {
    if (enrichedLeads.length === 0) return

    try {
      const response = await api.exportToExcel(enrichedLeads)
      api.downloadBlob(response.data, 'enriched_leads.xlsx')
    } catch (err) {
      setError('Failed to download Excel')
    }
  }

  const getPhaseIcon = (phase) => {
    switch (phase) {
      case 'classification': return <Mail className="h-5 w-5" />
      case 'extraction': return <Users className="h-5 w-5" />
      case 'enrichment': return <Sparkles className="h-5 w-5" />
      case 'complete': return <CheckCircle className="h-5 w-5" />
      default: return <Zap className="h-5 w-5" />
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl shadow-lg p-6 text-white">
        <div className="flex items-center space-x-3 mb-2">
          <Zap className="h-8 w-8" />
          <h1 className="text-2xl font-bold">Lead Processor</h1>
          <span className="px-2 py-1 bg-white/20 rounded-full text-xs font-medium">Streamlined</span>
        </div>
        <p className="text-indigo-100">
          One-click processing: Upload CSV → Classify emails → Extract referrals → Enrich with Apollo → Download leads
        </p>
        <div className="mt-4 flex items-center space-x-2 text-sm text-indigo-200">
          <span className="flex items-center space-x-1"><Mail className="h-4 w-4" /><span>Classify</span></span>
          <ArrowRight className="h-4 w-4" />
          <span className="flex items-center space-x-1"><Users className="h-4 w-4" /><span>Extract</span></span>
          <ArrowRight className="h-4 w-4" />
          <span className="flex items-center space-x-1"><Sparkles className="h-4 w-4" /><span>Enrich</span></span>
          <ArrowRight className="h-4 w-4" />
          <span className="flex items-center space-x-1"><Download className="h-4 w-4" /><span>Export</span></span>
        </div>
      </div>

      {/* Upload Section */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <ErrorAlert message={error} onClose={() => setError('')} />

        {!loading && !summary && (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-indigo-400 transition-colors">
            <Upload className="mx-auto h-12 w-12 text-gray-400" />
            <p className="mt-2 text-gray-600">Upload a CSV file with email threads</p>
            <p className="text-sm text-gray-500 mt-1">Must have a "Comments" column with email content</p>
            <label className="mt-4 inline-flex items-center px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer transition-colors shadow-md">
              <Zap className="h-5 w-5 mr-2" />
              <span className="font-medium">Process Emails</span>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
                disabled={loading}
              />
            </label>
          </div>
        )}

        {/* Processing Progress */}
        {loading && (
          <div className="space-y-6">
            {/* Phase indicator */}
            <div className="flex items-center justify-center space-x-2 text-indigo-600">
              {getPhaseIcon(currentPhase)}
              <span className="font-medium text-lg">{phaseMessage}</span>
            </div>

            {/* Classification Progress */}
            <div className={`p-4 rounded-lg border ${currentPhase === 'classification' ? 'bg-indigo-50 border-indigo-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center space-x-2 font-medium">
                  <Mail className={`h-5 w-5 ${currentPhase === 'classification' ? 'text-indigo-600' : 'text-gray-400'}`} />
                  <span>Phase 1: Classification</span>
                </span>
                <span className="text-sm text-gray-600">
                  {classificationProgress.current} / {classificationProgress.total}
                  {classificationProgress.referrals > 0 && (
                    <span className="ml-2 text-green-600">({classificationProgress.referrals} referrals)</span>
                  )}
                </span>
              </div>
              <ProgressBar processed={classificationProgress.current} total={classificationProgress.total} />
            </div>

            {/* Extraction Progress */}
            <div className={`p-4 rounded-lg border ${currentPhase === 'extraction' ? 'bg-indigo-50 border-indigo-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center space-x-2 font-medium">
                  <Users className={`h-5 w-5 ${currentPhase === 'extraction' ? 'text-indigo-600' : 'text-gray-400'}`} />
                  <span>Phase 2: Referral Extraction</span>
                </span>
                <span className="text-sm text-gray-600">
                  {extractionProgress.current} / {extractionProgress.total}
                </span>
              </div>
              <ProgressBar processed={extractionProgress.current} total={extractionProgress.total} />
            </div>

            {/* Enrichment Progress */}
            <div className={`p-4 rounded-lg border ${currentPhase === 'enrichment' ? 'bg-purple-50 border-purple-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center space-x-2 font-medium">
                  <Sparkles className={`h-5 w-5 ${currentPhase === 'enrichment' ? 'text-purple-600' : 'text-gray-400'}`} />
                  <span>Phase 3: Apollo Enrichment</span>
                </span>
                <span className="text-sm text-gray-600">
                  {enrichmentProgress.current} / {enrichmentProgress.total}
                </span>
              </div>
              <ProgressBar processed={enrichmentProgress.current} total={enrichmentProgress.total} />
            </div>
          </div>
        )}

        {/* Summary */}
        {summary && (
          <div className="space-y-6">
            {/* Summary Stats */}
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg p-6 border border-green-200">
              <div className="flex items-center space-x-2 text-green-700 mb-4">
                <CheckCircle className="h-6 w-6" />
                <span className="font-semibold text-lg">Processing Complete!</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg p-4 border border-green-100">
                  <div className="text-2xl font-bold text-gray-900">{summary.total_emails}</div>
                  <div className="text-sm text-gray-500">Emails Processed</div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-green-100">
                  <div className="text-2xl font-bold text-green-600">{summary.referrals_found}</div>
                  <div className="text-sm text-gray-500">Referrals Found</div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-green-100">
                  <div className="text-2xl font-bold text-purple-600">{summary.fully_enriched}</div>
                  <div className="text-sm text-gray-500">Fully Enriched</div>
                </div>
                <div className="bg-white rounded-lg p-4 border border-yellow-100">
                  <div className="text-2xl font-bold text-yellow-600">{summary.needs_review}</div>
                  <div className="text-sm text-gray-500">Needs Review</div>
                </div>
              </div>
            </div>

            {/* Download Buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleDownloadCSV}
                className="flex items-center space-x-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-md"
              >
                <Download className="h-5 w-5" />
                <span className="font-medium">Download CSV</span>
              </button>
              <button
                onClick={handleDownloadExcel}
                className="flex items-center space-x-2 px-6 py-3 bg-green-700 text-white rounded-lg hover:bg-green-800 transition-colors shadow-md"
              >
                <FileSpreadsheet className="h-5 w-5" />
                <span className="font-medium">Download Excel</span>
              </button>
              <button
                onClick={() => setShowSpreadsheet(true)}
                className="flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-md"
              >
                <Table className="h-5 w-5" />
                <span className="font-medium">View Spreadsheet</span>
              </button>
              <button
                onClick={() => {
                  setSummary(null)
                  setEnrichedLeads([])
                  setClassifiedEmails([])
                  setCurrentPhase(null)
                }}
                className="flex items-center space-x-2 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              >
                <Upload className="h-5 w-5" />
                <span className="font-medium">Process Another File</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Enriched Leads Table */}
      {enrichedLeads.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">
              Enriched Leads ({enrichedLeads.length})
            </h2>
          </div>
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organization</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">LinkedIn</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {enrichedLeads.map((lead, index) => (
                  <tr key={index} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-500">{index + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-2">
                        <User className="h-4 w-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-900">{lead.final_name || '-'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900">{lead.final_title || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-2">
                        <Building className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900">{lead.final_organization || '-'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {lead.final_email ? (
                        <div className="flex items-center space-x-2">
                          <AtSign className="h-4 w-4 text-blue-500" />
                          <span className="text-sm text-blue-600 font-mono">{lead.final_email}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {lead.final_phone ? (
                        <div className="flex items-center space-x-2">
                          <Phone className="h-4 w-4 text-green-500" />
                          <span className="text-sm text-gray-900">{lead.final_phone}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {lead.final_linkedin ? (
                        <a
                          href={lead.final_linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center space-x-1 text-blue-600 hover:text-blue-800"
                        >
                          <Linkedin className="h-4 w-4" />
                          <span className="text-sm">Profile</span>
                        </a>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {lead.enriched ? (
                        <span className="inline-flex items-center px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                          <CheckCircle className="h-3 w-3 mr-1" /> Enriched
                        </span>
                      ) : lead.needs_review ? (
                        <span className="inline-flex items-center px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full">
                          <AlertTriangle className="h-3 w-3 mr-1" /> Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full">
                          Partial
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Spreadsheet Modal */}
      {showSpreadsheet && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-7xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <div className="flex items-center space-x-3">
                <FileSpreadsheet className="h-6 w-6 text-green-600" />
                <h2 className="text-xl font-semibold text-gray-900">Enriched Leads Spreadsheet</h2>
                <span className="px-2 py-1 bg-gray-100 text-gray-600 text-sm rounded">
                  {enrichedLeads.length} leads
                </span>
              </div>
              <div className="flex items-center space-x-3">
                <button onClick={handleDownloadCSV} className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm">
                  <Download className="h-4 w-4" /><span>CSV</span>
                </button>
                <button onClick={handleDownloadExcel} className="flex items-center space-x-2 px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 text-sm">
                  <FileSpreadsheet className="h-4 w-4" /><span>Excel</span>
                </button>
                <button onClick={() => setShowSpreadsheet(false)} className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-gray-100 sticky top-0">
                  <tr>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">#</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Name</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Title</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Organization</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Email</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Phone</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">LinkedIn</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Location</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Source Company</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Social Proof</th>
                    <th className="border border-gray-300 px-2 py-2 text-left text-xs font-semibold text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedLeads.map((lead, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="border border-gray-300 px-2 py-2">{index + 1}</td>
                      <td className="border border-gray-300 px-2 py-2 font-medium">{lead.final_name || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2">{lead.final_title || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2">{lead.final_organization || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2 font-mono text-xs text-blue-600">{lead.final_email || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2">{lead.final_phone || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2">
                        {lead.final_linkedin ? (
                          <a href={lead.final_linkedin} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Link</a>
                        ) : '-'}
                      </td>
                      <td className="border border-gray-300 px-2 py-2">
                        {[lead.apollo_city, lead.apollo_state].filter(Boolean).join(', ') || '-'}
                      </td>
                      <td className="border border-gray-300 px-2 py-2">{lead.source_company || '-'}</td>
                      <td className="border border-gray-300 px-2 py-2 max-w-xs truncate" title={lead.social_proof_quote}>
                        {lead.social_proof_quote || '-'}
                      </td>
                      <td className="border border-gray-300 px-2 py-2">
                        {lead.enriched ? (
                          <span className="text-green-600">Enriched</span>
                        ) : lead.needs_review ? (
                          <span className="text-yellow-600">Review</span>
                        ) : (
                          <span className="text-gray-500">Partial</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between p-4 border-t border-gray-200 bg-gray-50">
              <div className="text-sm text-gray-600">
                {enrichedLeads.length} enriched leads
              </div>
              <button onClick={() => setShowSpreadsheet(false)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
