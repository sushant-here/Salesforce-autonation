import React, { useState, useEffect } from 'react'
import {
  Upload,
  Send,
  Download,
  FileSpreadsheet,
  User,
  Building,
  Mail,
  Phone,
  Quote,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Zap,
  Table,
  Filter,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react'
import LoadingSpinner from '../components/LoadingSpinner'
import ErrorAlert from '../components/ErrorAlert'
import ProgressBar from '../components/ProgressBar'
import * as api from '../services/api'

export default function ReferralExtraction() {
  const [emailText, setEmailText] = useState('')
  const [classification, setClassification] = useState('Referral')
  const [singleResult, setSingleResult] = useState(null)
  const [bulkResults, setBulkResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingText, setLoadingText] = useState('')
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('single')
  const [expandedRows, setExpandedRows] = useState({})
  const [progress, setProgress] = useState({ processed: 0, total: 0 })
  const [isStreaming, setIsStreaming] = useState(false)
  const [showSpreadsheet, setShowSpreadsheet] = useState(false)
  const [showFilterDropdown, setShowFilterDropdown] = useState(false)
  const [selectedStatuses, setSelectedStatuses] = useState([])
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })

  // Flatten referrals for table display
  const flattenedResults = bulkResults.flatMap((result, emailIdx) =>
    result.referrals.map((ref, refIdx) => ({
      emailIndex: emailIdx + 1,
      refIndex: refIdx + 1,
      ...ref,
      originalEmail: result.original_email,
      emailClassification: result.classification
    }))
  )

  // Handle sorting
  const handleSort = (key) => {
    setSortConfig(prev => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { key, direction: 'asc' }
    })
  }

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="h-3 w-3 opacity-40" />
    return sortConfig.direction === 'asc'
      ? <ArrowUp className="h-3 w-3" />
      : <ArrowDown className="h-3 w-3" />
  }

  // Get filtered and sorted results
  const filteredResults = (() => {
    let results = selectedStatuses.length === 0
      ? flattenedResults
      : flattenedResults.filter(r => {
          if (selectedStatuses.includes('needs_review') && r.needs_manual_review) return true
          if (selectedStatuses.includes('complete') && !r.needs_manual_review) return true
          return false
        })

    if (sortConfig.key) {
      results = [...results].sort((a, b) => {
        let aVal = a[sortConfig.key]
        let bVal = b[sortConfig.key]

        aVal = (aVal || '').toString().toLowerCase()
        bVal = (bVal || '').toString().toLowerCase()
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1
        return 0
      })
    }

    return results
  })()

  const toggleStatus = (status) => {
    setSelectedStatuses(prev =>
      prev.includes(status)
        ? prev.filter(s => s !== status)
        : [...prev, status]
    )
  }

  const clearFilters = () => setSelectedStatuses([])

  const extractReferral = async () => {
    if (!emailText.trim()) {
      setError('Please enter email text')
      return
    }

    setLoading(true)
    setLoadingText('Extracting referral information with Claude AI...')
    setError('')

    try {
      const response = await api.extractReferrals(emailText, classification)
      setSingleResult(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to extract referrals')
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setLoading(true)
    setIsStreaming(true)
    setLoadingText('Reading CSV file...')
    setError('')
    setBulkResults([])
    setProgress({ processed: 0, total: 0 })

    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const text = event.target.result
        const lines = text.split('\n')
        const headers = lines[0].split(',').map(h => h.trim().toLowerCase())

        // Find column indexes
        const emailColIdx = headers.findIndex(h =>
          h.includes('comment') || h.includes('email_text') || h.includes('email')
        )
        const classColIdx = headers.findIndex(h =>
          h.includes('classification') || h.includes('categorization') || h.includes('category')
        )

        if (emailColIdx === -1) {
          setError('CSV must have a Comments, email_text, or Email column')
          setLoading(false)
          setIsStreaming(false)
          return
        }

        // Parse emails - only those classified as Referral
        const emails = []
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i]
          if (!line.trim()) continue

          const cols = parseCSVLine(line)
          const emailText = cols[emailColIdx] || ''
          const classif = classColIdx !== -1 ? cols[classColIdx] : 'Referral'

          if (classif && classif.toLowerCase().includes('referral') && emailText.length > 10) {
            emails.push({
              email_text: emailText,
              classification: classif
            })
          }
        }

        if (emails.length === 0) {
          setError('No emails classified as "Referral" found in the CSV')
          setLoading(false)
          setIsStreaming(false)
          return
        }

        setProgress({ processed: 0, total: emails.length })
        setLoadingText(`Extracting referrals from ${emails.length} emails...`)

        // Use streaming endpoint
        api.extractReferralsStream(
          emails,
          (result) => {
            setBulkResults(prev => [...prev, result])
          },
          (processed, total) => {
            setProgress({ processed, total })
            setLoadingText(`Extracting referrals from email ${processed} of ${total}...`)
          },
          (processed, total) => {
            setLoading(false)
            setIsStreaming(false)
            setLoadingText('')
          },
          (errorMsg) => {
            setError(errorMsg)
            setLoading(false)
            setIsStreaming(false)
          }
        )
      } catch (err) {
        setError(err.message || 'Failed to process CSV file')
        setLoading(false)
        setIsStreaming(false)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const parseCSVLine = (line) => {
    const result = []
    let current = ''
    let inQuotes = false

    for (let i = 0; i < line.length; i++) {
      const char = line[i]
      if (char === '"') {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim())
        current = ''
      } else {
        current += char
      }
    }
    result.push(current.trim())
    return result
  }

  const handleDownloadCSV = async () => {
    const flatData = filteredResults.map(ref => ({
      email_index: ref.emailIndex,
      referral_name: ref.full_name || '',
      referral_title: ref.title_role || '',
      referral_org: ref.organization || '',
      referral_email: ref.email || '',
      referral_phone: ref.phone || '',
      social_proof: ref.social_proof_quote || '',
      needs_review: ref.needs_manual_review ? 'Yes' : 'No',
      status: ref.enrichment_status
    }))

    try {
      const response = await api.exportToCSV(flatData)
      api.downloadBlob(response.data, 'extracted_referrals.csv')
    } catch (err) {
      setError('Failed to download CSV')
    }
  }

  const handleDownloadExcel = async () => {
    const flatData = filteredResults.map(ref => ({
      email_index: ref.emailIndex,
      referral_name: ref.full_name || '',
      referral_title: ref.title_role || '',
      referral_org: ref.organization || '',
      referral_email: ref.email || '',
      referral_phone: ref.phone || '',
      social_proof: ref.social_proof_quote || '',
      needs_review: ref.needs_manual_review ? 'Yes' : 'No',
      status: ref.enrichment_status
    }))

    try {
      const response = await api.exportToExcel(flatData)
      api.downloadBlob(response.data, 'extracted_referrals.xlsx')
    } catch (err) {
      setError('Failed to download Excel')
    }
  }

  const toggleRow = (index) => {
    setExpandedRows(prev => ({ ...prev, [index]: !prev[index] }))
  }

  const getStats = () => {
    let total = flattenedResults.length
    let needsReview = flattenedResults.filter(r => r.needs_manual_review).length
    let complete = flattenedResults.filter(r => !r.needs_manual_review).length
    return { total, needsReview, complete }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Flow 2: Referral Extraction</h1>
        <p className="text-gray-600">
          Extract referral information from emails classified as "Referral". Includes name, title,
          organization, contact info, and social proof quotes.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            <button
              onClick={() => setActiveTab('single')}
              className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'single'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Single Email
            </button>
            <button
              onClick={() => setActiveTab('bulk')}
              className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'bulk'
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              CSV Upload (Classified)
            </button>
          </nav>
        </div>

        <div className="p-6">
          <ErrorAlert message={error} onClose={() => setError('')} />

          {/* Single Email Tab */}
          {activeTab === 'single' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Classification
                </label>
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value)}
                  className="w-full max-w-xs px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Referral">Referral</option>
                  <option value="Complete Referral">Complete Referral</option>
                  <option value="Incomplete Referral">Incomplete Referral</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Thread Text *
                </label>
                <textarea
                  value={emailText}
                  onChange={(e) => setEmailText(e.target.value)}
                  rows={10}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono text-sm"
                  placeholder="Paste the email thread that was classified as a Referral..."
                />
              </div>

              <button
                onClick={extractReferral}
                disabled={loading}
                className="flex items-center space-x-2 px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                <Send className="h-5 w-5" />
                <span>Extract Referrals</span>
              </button>

              {loading && <LoadingSpinner text={loadingText} />}

              {/* Single Result Display */}
              {singleResult && !loading && (
                <div className="mt-6 space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900">Extracted Referrals</h3>

                  {singleResult.referrals.length === 0 ? (
                    <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-yellow-700">No referrals found in this email.</p>
                    </div>
                  ) : (
                    singleResult.referrals.map((ref, idx) => (
                      <ReferralCard key={idx} referral={ref} index={idx} />
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* CSV Upload Tab */}
          {activeTab === 'bulk' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center space-x-2">
                  <Zap className="h-5 w-5 text-blue-600" />
                  <div>
                    <h4 className="font-medium text-blue-900">Upload Classified Emails</h4>
                    <p className="text-sm text-blue-700">
                      Upload a CSV from Flow 1 output. Only emails marked as "Referral" will be processed.
                      Results stream in real-time.
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-indigo-400 transition-colors">
                <Upload className="mx-auto h-12 w-12 text-gray-400" />
                <p className="mt-2 text-gray-600">Upload classified CSV file</p>
                <label className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer transition-colors">
                  <Upload className="h-5 w-5 mr-2" />
                  <span>Choose CSV File</span>
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={loading}
                  />
                </label>
              </div>

              {/* Streaming Progress */}
              {isStreaming && (
                <div className="space-y-3 p-4 bg-indigo-50 rounded-lg border border-indigo-200">
                  <div className="flex items-center space-x-2 text-indigo-700">
                    <Zap className="h-5 w-5 animate-pulse" />
                    <span className="font-medium">{loadingText}</span>
                  </div>
                  <ProgressBar
                    processed={progress.processed}
                    total={progress.total}
                    label="Extraction Progress"
                  />
                </div>
              )}

              {loading && !isStreaming && <LoadingSpinner text={loadingText} />}
            </div>
          )}
        </div>
      </div>

      {/* Bulk Results */}
      {flattenedResults.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  Extracted Referrals
                  {isStreaming && <span className="ml-2 text-indigo-600 animate-pulse">Live</span>}
                </h2>
                <div className="mt-2 flex space-x-6 text-sm">
                  <span className="text-gray-600">
                    Total: <strong className="text-gray-900">{getStats().total}</strong>
                  </span>
                  <span className="text-green-600">
                    Complete: <strong>{getStats().complete}</strong>
                  </span>
                  <span className="text-yellow-600">
                    Needs Review: <strong>{getStats().needsReview}</strong>
                  </span>
                </div>
              </div>
              {!isStreaming && (
                <div className="flex space-x-3">
                  <button
                    onClick={handleDownloadCSV}
                    className="flex items-center space-x-2 px-5 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-sm"
                  >
                    <Download className="h-5 w-5" />
                    <span className="font-medium">Download CSV</span>
                  </button>
                  <button
                    onClick={() => setShowSpreadsheet(true)}
                    className="flex items-center space-x-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                  >
                    <Table className="h-5 w-5" />
                    <span className="font-medium">See in Spreadsheet</span>
                  </button>
                </div>
              )}
            </div>

            {/* Filter Section */}
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="relative">
                    <button
                      onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                      className={`flex items-center space-x-2 px-4 py-2 border rounded-lg transition-colors ${
                        selectedStatuses.length > 0
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                          : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <Filter className="h-4 w-4" />
                      <span>Filter by Status</span>
                      {selectedStatuses.length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-indigo-600 text-white text-xs rounded-full">
                          {selectedStatuses.length}
                        </span>
                      )}
                      <ChevronDown className="h-4 w-4" />
                    </button>

                    {showFilterDropdown && (
                      <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-10">
                        <div className="p-2">
                          <label className="flex items-center justify-between p-2 hover:bg-gray-50 rounded cursor-pointer">
                            <div className="flex items-center space-x-3">
                              <div className={`w-5 h-5 rounded border flex items-center justify-center ${
                                selectedStatuses.includes('complete')
                                  ? 'bg-green-600 border-green-600'
                                  : 'border-gray-300'
                              }`}>
                                {selectedStatuses.includes('complete') && <Check className="h-3 w-3 text-white" />}
                              </div>
                              <span className="flex items-center space-x-1 text-green-700">
                                <CheckCircle className="h-4 w-4" />
                                <span>Complete</span>
                              </span>
                            </div>
                            <span className="text-sm text-gray-500">{getStats().complete}</span>
                            <input type="checkbox" className="hidden" checked={selectedStatuses.includes('complete')} onChange={() => toggleStatus('complete')} />
                          </label>
                          <label className="flex items-center justify-between p-2 hover:bg-gray-50 rounded cursor-pointer">
                            <div className="flex items-center space-x-3">
                              <div className={`w-5 h-5 rounded border flex items-center justify-center ${
                                selectedStatuses.includes('needs_review')
                                  ? 'bg-yellow-600 border-yellow-600'
                                  : 'border-gray-300'
                              }`}>
                                {selectedStatuses.includes('needs_review') && <Check className="h-3 w-3 text-white" />}
                              </div>
                              <span className="flex items-center space-x-1 text-yellow-700">
                                <AlertTriangle className="h-4 w-4" />
                                <span>Needs Review</span>
                              </span>
                            </div>
                            <span className="text-sm text-gray-500">{getStats().needsReview}</span>
                            <input type="checkbox" className="hidden" checked={selectedStatuses.includes('needs_review')} onChange={() => toggleStatus('needs_review')} />
                          </label>
                        </div>
                        <div className="p-2 border-t border-gray-200">
                          <button
                            onClick={() => setShowFilterDropdown(false)}
                            className="w-full px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
                          >
                            Apply Filter
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedStatuses.length > 0 && (
                    <button onClick={clearFilters} className="text-xs text-gray-500 hover:text-gray-700 underline">
                      Clear filters
                    </button>
                  )}
                </div>

                <div className="text-sm text-gray-600">
                  {selectedStatuses.length > 0 ? (
                    <span>Showing <strong>{filteredResults.length}</strong> of {flattenedResults.length} referrals</span>
                  ) : (
                    <span><strong>{flattenedResults.length}</strong> total referrals</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Results Table */}
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                  <th onClick={() => handleSort('full_name')} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100">
                    <div className="flex items-center space-x-1"><span>Name</span>{getSortIcon('full_name')}</div>
                  </th>
                  <th onClick={() => handleSort('title_role')} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100">
                    <div className="flex items-center space-x-1"><span>Title</span>{getSortIcon('title_role')}</div>
                  </th>
                  <th onClick={() => handleSort('organization')} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100">
                    <div className="flex items-center space-x-1"><span>Organization</span>{getSortIcon('organization')}</div>
                  </th>
                  <th onClick={() => handleSort('email')} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100">
                    <div className="flex items-center space-x-1"><span>Email</span>{getSortIcon('email')}</div>
                  </th>
                  <th onClick={() => handleSort('phone')} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100">
                    <div className="flex items-center space-x-1"><span>Phone</span>{getSortIcon('phone')}</div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredResults.map((ref, index) => (
                  <React.Fragment key={index}>
                    <tr className={`hover:bg-gray-50 ${index === filteredResults.length - 1 && isStreaming ? 'bg-indigo-50' : ''}`}>
                      <td className="px-4 py-3 text-sm text-gray-500">{index + 1}</td>
                      <td className="px-4 py-3 text-sm text-gray-900 font-medium">{ref.full_name || '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{ref.title_role || '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{ref.organization || '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-900 font-mono text-xs">{ref.email || '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{ref.phone || '-'}</td>
                      <td className="px-4 py-3">
                        {ref.needs_manual_review ? (
                          <span className="inline-flex items-center px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full">
                            <AlertTriangle className="h-3 w-3 mr-1" /> Review
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                            <CheckCircle className="h-3 w-3 mr-1" /> Complete
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => toggleRow(index)} className="text-indigo-600 hover:text-indigo-900 p-1">
                          {expandedRows[index] ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                        </button>
                      </td>
                    </tr>
                    {expandedRows[index] && (
                      <tr className="bg-gray-50">
                        <td colSpan={8} className="px-4 py-4">
                          <div className="space-y-3">
                            {ref.social_proof_quote && (
                              <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-100">
                                <div className="flex items-start space-x-2">
                                  <Quote className="h-4 w-4 text-indigo-500 mt-1 flex-shrink-0" />
                                  <div>
                                    <span className="text-xs text-indigo-600 font-medium">Social Proof Quote</span>
                                    <p className="mt-1 text-sm text-gray-700 italic">"{ref.social_proof_quote}"</p>
                                  </div>
                                </div>
                              </div>
                            )}
                            <div>
                              <span className="text-sm text-gray-500">From Email #{ref.emailIndex}:</span>
                              <p className="mt-1 text-sm text-gray-600 bg-white p-3 rounded border max-h-32 overflow-y-auto font-mono">
                                {ref.originalEmail}
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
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
                <h2 className="text-xl font-semibold text-gray-900">Extracted Referrals Spreadsheet</h2>
                <span className="px-2 py-1 bg-gray-100 text-gray-600 text-sm rounded">
                  {filteredResults.length} rows
                </span>
              </div>
              <div className="flex items-center space-x-3">
                <button onClick={handleDownloadCSV} className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm">
                  <Download className="h-4 w-4" /><span>Download CSV</span>
                </button>
                <button onClick={handleDownloadExcel} className="flex items-center space-x-2 px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 transition-colors text-sm">
                  <FileSpreadsheet className="h-4 w-4" /><span>Download Excel</span>
                </button>
                <button onClick={() => setShowSpreadsheet(false)} className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse">
                <thead className="bg-gray-100 sticky top-0">
                  <tr>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100">#</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[150px]">Name</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[150px]">Title</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[180px]">Organization</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[180px]">Email</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[120px]">Phone</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[300px]">Social Proof</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[100px]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((ref, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-600">{index + 1}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900 font-medium">{ref.full_name || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">{ref.title_role || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">{ref.organization || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900 font-mono text-xs">{ref.email || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">{ref.phone || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-700">{ref.social_proof_quote || '-'}</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm">
                        {ref.needs_manual_review ? (
                          <span className="text-yellow-700">Needs Review</span>
                        ) : (
                          <span className="text-green-700">Complete</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between p-4 border-t border-gray-200 bg-gray-50">
              <div className="text-sm text-gray-600">
                Showing {filteredResults.length} referrals
              </div>
              <button onClick={() => setShowSpreadsheet(false)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Referral Card Component
function ReferralCard({ referral, index }) {
  const ref = referral

  return (
    <div className={`p-4 rounded-lg border ${
      ref.needs_manual_review
        ? 'bg-yellow-50 border-yellow-200'
        : 'bg-green-50 border-green-200'
    }`}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-medium text-gray-900">Referral #{index + 1}</h4>
        {ref.needs_manual_review ? (
          <span className="flex items-center space-x-1 text-yellow-700 text-sm">
            <AlertTriangle className="h-4 w-4" />
            <span>Needs Manual Review</span>
          </span>
        ) : (
          <span className="flex items-center space-x-1 text-green-700 text-sm">
            <CheckCircle className="h-4 w-4" />
            <span>Complete</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <InfoItem icon={User} label="Name" value={ref.full_name} />
        <InfoItem icon={Building} label="Title/Role" value={ref.title_role} />
        <InfoItem icon={Building} label="Organization" value={ref.organization} />
        <InfoItem icon={Mail} label="Email" value={ref.email} />
        <InfoItem icon={Phone} label="Phone" value={ref.phone} />
      </div>

      {ref.social_proof_quote && (
        <div className="mt-3 p-3 bg-white rounded border border-indigo-100">
          <div className="flex items-start space-x-2">
            <Quote className="h-4 w-4 text-indigo-500 mt-1 flex-shrink-0" />
            <div>
              <span className="text-xs text-indigo-600 font-medium">Social Proof Quote</span>
              <p className="mt-1 text-sm text-gray-700 italic">"{ref.social_proof_quote}"</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function InfoItem({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center space-x-2">
      <Icon className="h-4 w-4 text-gray-400 flex-shrink-0" />
      <div className="min-w-0">
        <span className="text-xs text-gray-500">{label}</span>
        <p className="text-sm font-medium text-gray-900 truncate">{value || 'Not found'}</p>
      </div>
    </div>
  )
}
