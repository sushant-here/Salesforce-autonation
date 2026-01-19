import React, { useState, useEffect } from 'react'
import {
  Upload,
  Send,
  Download,
  FileSpreadsheet,
  Globe,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Zap,
  X,
  Table,
  Filter,
  Check,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react'
import CategoryBadge from '../components/CategoryBadge'
import LoadingSpinner from '../components/LoadingSpinner'
import ErrorAlert from '../components/ErrorAlert'
import ConfidenceBar from '../components/ConfidenceBar'
import ProgressBar from '../components/ProgressBar'
import * as api from '../services/api'

export default function IntentClassification() {
  const [emailText, setEmailText] = useState('')
  const [subject, setSubject] = useState('')
  const [company, setCompany] = useState('')
  const [singleResult, setSingleResult] = useState(null)
  const [bulkResults, setBulkResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingText, setLoadingText] = useState('')
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('single')
  const [apiUrl, setApiUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [expandedRows, setExpandedRows] = useState({})
  const [apiHealthy, setApiHealthy] = useState(null)
  const [progress, setProgress] = useState({ processed: 0, total: 0 })
  const [isStreaming, setIsStreaming] = useState(false)
  const [showSpreadsheet, setShowSpreadsheet] = useState(false)
  const [selectedCategories, setSelectedCategories] = useState([])
  const [showFilterDropdown, setShowFilterDropdown] = useState(false)
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })
  const [showDownloadDropdown, setShowDownloadDropdown] = useState(false)
  const [downloadCategories, setDownloadCategories] = useState([])

  // Handle column header click for sorting
  const handleSort = (key) => {
    setSortConfig(prev => {
      if (prev.key === key) {
        // Toggle direction if same column
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      // New column, start with ascending
      return { key, direction: 'asc' }
    })
  }

  // Parse date string to Date object for sorting
  const parseDate = (dateStr) => {
    if (!dateStr) return new Date(0)
    const parts = dateStr.split('/')
    if (parts.length === 3) {
      const month = parseInt(parts[0]) - 1
      const day = parseInt(parts[1])
      let year = parseInt(parts[2])
      if (year < 100) year += 2000
      return new Date(year, month, day)
    }
    return new Date(dateStr)
  }

  // Get sort icon for column header
  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="h-3 w-3 opacity-40" />
    return sortConfig.direction === 'asc'
      ? <ArrowUp className="h-3 w-3" />
      : <ArrowDown className="h-3 w-3" />
  }

  // All available categories (10 categories based on Wayground hackathon requirements)
  const allCategories = [
    'Complete Referral',      // Has referral with contact info
    'Incomplete Referral',    // Has referral but missing contact info
    'Direct Engagement',      // Teacher interested, asking questions
    'Meeting Request',        // Wants to schedule a call or meeting
    'Follow Up Later',        // Interested but not now
    'Not Interested',         // Declines, unsubscribe
    'Wrong Contact',          // Not the right person
    'Support Request',        // Technical issues
    'Out of Office',          // Auto-reply
    'Miscellaneous Engagement' // Doesn't fit other categories
  ]

  // Category groups for quick filters
  const categoryGroups = {
    actionable: ['Complete Referral', 'Incomplete Referral', 'Meeting Request', 'Direct Engagement'],
    referrals: ['Complete Referral', 'Incomplete Referral'],
    followUp: ['Follow Up Later', 'Meeting Request'],
    negative: ['Not Interested', 'Wrong Contact'],
    other: ['Support Request', 'Out of Office', 'Miscellaneous Engagement']
  }

  // Get filtered and sorted results
  const filteredResults = (() => {
    let results = selectedCategories.length === 0
      ? bulkResults
      : bulkResults.filter(r => selectedCategories.includes(r.classification))

    // Apply sorting if a column is selected
    if (sortConfig.key) {
      results = [...results].sort((a, b) => {
        let aVal = a[sortConfig.key]
        let bVal = b[sortConfig.key]

        // Special handling for date column
        if (sortConfig.key === 'date') {
          aVal = parseDate(aVal)
          bVal = parseDate(bVal)
          return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal
        }

        // Special handling for confidence (numeric)
        if (sortConfig.key === 'confidence') {
          aVal = aVal || 0
          bVal = bVal || 0
          return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal
        }

        // String comparison for other columns
        aVal = (aVal || '').toString().toLowerCase()
        bVal = (bVal || '').toString().toLowerCase()
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1
        return 0
      })
    }

    return results
  })()

  // Toggle category selection
  const toggleCategory = (category) => {
    setSelectedCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    )
  }

  // Select all categories
  const selectAllCategories = () => {
    const availableCategories = Object.keys(getCategoryCounts())
    setSelectedCategories(availableCategories)
  }

  // Clear all category filters
  const clearFilters = () => {
    setSelectedCategories([])
  }

  useEffect(() => {
    checkApiHealth()
  }, [])

  const checkApiHealth = async () => {
    try {
      const response = await api.checkHealth()
      setApiHealthy(response.data.api_key_configured)
    } catch (err) {
      setApiHealthy(false)
    }
  }

  const classifySingleEmail = async () => {
    if (!emailText.trim()) {
      setError('Please enter email text')
      return
    }

    setLoading(true)
    setLoadingText('Classifying email with Claude AI...')
    setError('')

    try {
      const response = await api.classifySingleEmail({
        email_text: emailText,
        subject,
        company
      })
      setSingleResult(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to classify email')
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setLoading(true)
    setIsStreaming(true)
    setLoadingText('Processing CSV file...')
    setError('')
    setBulkResults([])
    setProgress({ processed: 0, total: 0 })

    // Use streaming endpoint
    api.classifyCSVStream(
      file,
      // onResult - called for each classified email
      (result) => {
        setBulkResults(prev => [...prev, result])
      },
      // onProgress - called with progress updates
      (processed, total) => {
        setProgress({ processed, total })
        setLoadingText(`Classifying email ${processed} of ${total}...`)
      },
      // onComplete - called when all done
      (processed, total) => {
        setLoading(false)
        setIsStreaming(false)
        setLoadingText('')
      },
      // onError - called on error
      (errorMsg) => {
        setError(errorMsg)
        setLoading(false)
        setIsStreaming(false)
      }
    )

    e.target.value = '' // Reset file input
  }

  const fetchFromExternalAPI = async () => {
    if (!apiUrl) {
      setError('Please enter API URL')
      return
    }

    setLoading(true)
    setLoadingText('Fetching emails from external API...')
    setError('')

    try {
      const response = await api.fetchFromExternalAPI({
        api_url: apiUrl,
        api_key: apiKey || null
      })

      if (Array.isArray(response.data)) {
        const emails = response.data.map(item => ({
          email_text: item.Comments || item.email_text || item.body || '',
          subject: item.Subject || item.subject || '',
          company: item['Company / Account'] || item.company || ''
        }))

        setLoadingText(`Classifying ${emails.length} emails...`)
        const classifyResponse = await api.classifyBulkEmails(emails)
        setBulkResults(classifyResponse.data.results)
      } else {
        setError('Unexpected API response format')
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to fetch from external API')
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadCSV = async () => {
    try {
      const dataToExport = filteredResults
      const response = await api.exportToCSV(dataToExport)
      const filename = selectedCategories.length > 0
        ? `classified_emails_${selectedCategories.join('_')}.csv`
        : 'classified_emails.csv'
      api.downloadBlob(response.data, filename)
    } catch (err) {
      setError('Failed to download CSV')
    }
  }

  const handleDownloadExcel = async () => {
    try {
      const dataToExport = filteredResults
      const response = await api.exportToExcel(dataToExport)
      const filename = selectedCategories.length > 0
        ? `classified_emails_${selectedCategories.join('_')}.xlsx`
        : 'classified_emails.xlsx'
      api.downloadBlob(response.data, filename)
    } catch (err) {
      setError('Failed to download Excel')
    }
  }

  // Download with specific categories
  const handleDownloadWithCategories = async (categories, format = 'csv') => {
    try {
      const dataToExport = categories.length === 0
        ? bulkResults
        : bulkResults.filter(r => categories.includes(r.classification))

      if (dataToExport.length === 0) {
        setError('No emails found for selected categories')
        return
      }

      const categoryLabel = categories.length === 0
        ? 'all'
        : categories.length === 1
          ? categories[0].toLowerCase().replace(/\s+/g, '_')
          : 'selected'

      if (format === 'csv') {
        const response = await api.exportToCSV(dataToExport)
        api.downloadBlob(response.data, `classified_emails_${categoryLabel}.csv`)
      } else {
        const response = await api.exportToExcel(dataToExport)
        api.downloadBlob(response.data, `classified_emails_${categoryLabel}.xlsx`)
      }
      setShowDownloadDropdown(false)
    } catch (err) {
      setError('Failed to download')
    }
  }

  // Toggle download category selection
  const toggleDownloadCategory = (category) => {
    setDownloadCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    )
  }

  const toggleRow = (index) => {
    setExpandedRows(prev => ({ ...prev, [index]: !prev[index] }))
  }

  const getCategoryCounts = () => {
    const counts = {}
    bulkResults.forEach(r => {
      counts[r.classification] = (counts[r.classification] || 0) + 1
    })
    return counts
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Flow 1: Intent Classification</h1>
            <p className="text-gray-600">
              Classify email replies into categories using Claude AI
            </p>
          </div>
          <div className="flex items-center space-x-2">
            {apiHealthy === true && (
              <span className="flex items-center space-x-1 text-green-600 text-sm">
                <CheckCircle className="h-4 w-4" />
                <span>API Connected</span>
              </span>
            )}
            {apiHealthy === false && (
              <span className="text-red-600 text-sm">API Key Not Configured</span>
            )}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            {['single', 'bulk', 'api'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab === 'single' && 'Single Email'}
                {tab === 'bulk' && 'CSV Upload'}
                {tab === 'api' && 'External API'}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          <ErrorAlert message={error} onClose={() => setError('')} />

          {/* Single Email Tab */}
          {activeTab === 'single' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Subject (optional)
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Email subject line"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Company/School (optional)
                  </label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Company or school name"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Thread Text *
                </label>
                <textarea
                  value={emailText}
                  onChange={(e) => setEmailText(e.target.value)}
                  rows={10}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono text-sm"
                  placeholder="Paste the full email thread here..."
                />
              </div>

              <button
                onClick={classifySingleEmail}
                disabled={loading}
                className="flex items-center space-x-2 px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Send className="h-5 w-5" />
                <span>Classify Email</span>
              </button>

              {loading && <LoadingSpinner text={loadingText} />}

              {/* Single Result Display */}
              {singleResult && !loading && (
                <div className="mt-6 p-6 bg-gray-50 rounded-lg border border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Classification Result</h3>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-3">
                      <span className="text-gray-600 w-24">Category:</span>
                      <CategoryBadge category={singleResult.classification.category} />
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="text-gray-600 w-24">Confidence:</span>
                      <ConfidenceBar confidence={singleResult.classification.confidence} />
                    </div>
                    <div>
                      <span className="text-gray-600">Reasoning:</span>
                      <p className="mt-2 text-gray-800 bg-white p-4 rounded border border-gray-200">
                        {singleResult.classification.reasoning}
                      </p>
                    </div>
                  </div>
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
                  <p className="text-sm text-blue-700">
                    <strong>Live Streaming:</strong> Results appear as each email is classified.
                    Upload a CSV with a <strong>"Comments"</strong> column containing email text.
                  </p>
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-indigo-400 transition-colors">
                <Upload className="mx-auto h-12 w-12 text-gray-400" />
                <p className="mt-2 text-gray-600">Upload a CSV file with email threads</p>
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
                    label="Classification Progress"
                  />
                </div>
              )}

              {loading && !isStreaming && <LoadingSpinner text={loadingText} />}
            </div>
          )}

          {/* External API Tab */}
          {activeTab === 'api' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-medium text-blue-900">Fetch emails from external API</h4>
                <p className="text-sm text-blue-700">
                  Connect to Metabase or another data source to fetch emails directly.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    API URL *
                  </label>
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="https://metabase.example.com/api/card/123/query/json"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    API Key (optional)
                  </label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Your API key"
                  />
                </div>

                <button
                  onClick={fetchFromExternalAPI}
                  disabled={loading}
                  className="flex items-center space-x-2 px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <Globe className="h-5 w-5" />
                  <span>Fetch & Classify</span>
                </button>
              </div>

              {loading && <LoadingSpinner text={loadingText} />}
            </div>
          )}
        </div>
      </div>

      {/* Bulk Results - Shows in real-time during streaming */}
      {bulkResults.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  Classification Results
                  {isStreaming && <span className="ml-2 text-indigo-600 animate-pulse">Live</span>}
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(getCategoryCounts()).map(([cat, count]) => (
                    <span key={cat} className="text-sm">
                      <CategoryBadge category={cat} /> <span className="ml-1 text-gray-600">{count}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex space-x-3">
                  {/* Download Dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setShowDownloadDropdown(!showDownloadDropdown)}
                      className="flex items-center space-x-2 px-5 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-sm"
                    >
                      <Download className="h-5 w-5" />
                      <span className="font-medium">Download CSV</span>
                      <ChevronDown className="h-4 w-4" />
                    </button>

                    {showDownloadDropdown && (
                      <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-lg shadow-lg border border-gray-200 z-20">
                        <div className="p-3 border-b border-gray-200">
                          <span className="text-sm font-medium text-gray-700">Quick Download</span>
                        </div>

                        {/* Quick Options */}
                        <div className="p-2 border-b border-gray-200 space-y-1">
                          <button
                            onClick={() => handleDownloadWithCategories([], 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 rounded flex justify-between items-center"
                          >
                            <span>All Categories</span>
                            <span className="text-gray-500">{bulkResults.length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(categoryGroups.actionable, 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 rounded flex justify-between items-center text-indigo-700"
                          >
                            <span className="flex items-center space-x-2">
                              <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
                              <span>All Actionable</span>
                            </span>
                            <span>{bulkResults.filter(r => categoryGroups.actionable.includes(r.classification)).length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(categoryGroups.referrals, 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-green-50 rounded flex justify-between items-center text-green-700"
                          >
                            <span className="flex items-center space-x-2">
                              <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                              <span>All Referrals</span>
                            </span>
                            <span>{bulkResults.filter(r => categoryGroups.referrals.includes(r.classification)).length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(['Complete Referral'], 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-green-50 rounded flex justify-between items-center text-green-600 pl-6"
                          >
                            <span>Complete Referrals</span>
                            <span>{bulkResults.filter(r => r.classification === 'Complete Referral').length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(['Incomplete Referral'], 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50 rounded flex justify-between items-center text-emerald-600 pl-6"
                          >
                            <span>Incomplete Referrals</span>
                            <span>{bulkResults.filter(r => r.classification === 'Incomplete Referral').length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(['Meeting Request', 'Direct Engagement'], 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 rounded flex justify-between items-center text-blue-700"
                          >
                            <span className="flex items-center space-x-2">
                              <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                              <span>Meetings & Engagement</span>
                            </span>
                            <span>{bulkResults.filter(r => ['Meeting Request', 'Direct Engagement'].includes(r.classification)).length}</span>
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(categoryGroups.negative, 'csv')}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 rounded flex justify-between items-center text-red-700"
                          >
                            <span className="flex items-center space-x-2">
                              <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                              <span>Not Interested / Wrong</span>
                            </span>
                            <span>{bulkResults.filter(r => categoryGroups.negative.includes(r.classification)).length}</span>
                          </button>
                        </div>

                        {/* Custom Selection */}
                        <div className="p-3 border-b border-gray-200">
                          <span className="text-xs font-medium text-gray-500 uppercase">Custom Selection</span>
                          <div className="mt-2 space-y-1">
                            {Object.keys(getCategoryCounts()).map(cat => (
                              <label key={cat} className="flex items-center justify-between p-2 hover:bg-gray-50 rounded cursor-pointer">
                                <div className="flex items-center space-x-2">
                                  <input
                                    type="checkbox"
                                    checked={downloadCategories.includes(cat)}
                                    onChange={() => toggleDownloadCategory(cat)}
                                    className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                                  />
                                  <span className="text-sm">{cat}</span>
                                </div>
                                <span className="text-xs text-gray-500">{getCategoryCounts()[cat]}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        {/* Download Buttons */}
                        <div className="p-3 flex space-x-2">
                          <button
                            onClick={() => handleDownloadWithCategories(downloadCategories, 'csv')}
                            disabled={downloadCategories.length === 0}
                            className="flex-1 px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            CSV ({downloadCategories.length === 0 ? 'Select' : downloadCategories.length})
                          </button>
                          <button
                            onClick={() => handleDownloadWithCategories(downloadCategories, 'excel')}
                            disabled={downloadCategories.length === 0}
                            className="flex-1 px-3 py-2 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Excel ({downloadCategories.length === 0 ? 'Select' : downloadCategories.length})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => setShowSpreadsheet(true)}
                    className="flex items-center space-x-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                  >
                    <Table className="h-5 w-5" />
                    <span className="font-medium">See in Spreadsheet</span>
                  </button>
                </div>
            </div>

            {/* Filter & Sort Section */}
            <div className="mt-4 pt-4 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    {/* Filter Button */}
                    <div className="relative">
                      <button
                        onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                        className={`flex items-center space-x-2 px-4 py-2 border rounded-lg transition-colors ${
                          selectedCategories.length > 0
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <Filter className="h-4 w-4" />
                        <span>Filter by Category</span>
                        {selectedCategories.length > 0 && (
                          <span className="ml-1 px-2 py-0.5 bg-indigo-600 text-white text-xs rounded-full">
                            {selectedCategories.length}
                          </span>
                        )}
                        <ChevronDown className="h-4 w-4" />
                      </button>

                      {/* Filter Dropdown */}
                      {showFilterDropdown && (
                        <div className="absolute top-full left-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-10">
                          <div className="p-2 border-b border-gray-200">
                            <div className="flex justify-between">
                              <button
                                onClick={selectAllCategories}
                                className="text-xs text-indigo-600 hover:text-indigo-800"
                              >
                                Select All
                              </button>
                              <button
                                onClick={clearFilters}
                                className="text-xs text-gray-500 hover:text-gray-700"
                              >
                                Clear All
                              </button>
                            </div>
                          </div>
                          <div className="p-2 max-h-64 overflow-y-auto">
                            {Object.entries(getCategoryCounts()).map(([category, count]) => (
                              <label
                                key={category}
                                className="flex items-center justify-between p-2 hover:bg-gray-50 rounded cursor-pointer"
                              >
                                <div className="flex items-center space-x-3">
                                  <div
                                    className={`w-5 h-5 rounded border flex items-center justify-center ${
                                      selectedCategories.includes(category)
                                        ? 'bg-indigo-600 border-indigo-600'
                                        : 'border-gray-300'
                                    }`}
                                  >
                                    {selectedCategories.includes(category) && (
                                      <Check className="h-3 w-3 text-white" />
                                    )}
                                  </div>
                                  <CategoryBadge category={category} />
                                </div>
                                <span className="text-sm text-gray-500">{count}</span>
                                <input
                                  type="checkbox"
                                  className="hidden"
                                  checked={selectedCategories.includes(category)}
                                  onChange={() => toggleCategory(category)}
                                />
                              </label>
                            ))}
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

                    {/* Active filters display */}
                    {selectedCategories.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <span className="text-sm text-gray-500">Showing:</span>
                        <div className="flex flex-wrap gap-1">
                          {selectedCategories.map(cat => (
                            <span
                              key={cat}
                              className="inline-flex items-center px-2 py-1 bg-indigo-100 text-indigo-800 text-xs rounded-full"
                            >
                              {cat}
                              <button
                                onClick={() => toggleCategory(cat)}
                                className="ml-1 hover:text-indigo-600"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <button
                          onClick={clearFilters}
                          className="text-xs text-gray-500 hover:text-gray-700 underline"
                        >
                          Clear all
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Results count */}
                  <div className="text-sm text-gray-600">
                    {selectedCategories.length > 0 ? (
                      <span>
                        Showing <strong>{filteredResults.length}</strong> of {bulkResults.length} emails
                      </span>
                    ) : (
                      <span>
                        <strong>{bulkResults.length}</strong> total emails
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                  <th
                    onClick={() => handleSort('date')}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Date</span>
                      {getSortIcon('date')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('company')}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Company</span>
                      {getSortIcon('company')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('subject')}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Subject</span>
                      {getSortIcon('subject')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('classification')}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Classification</span>
                      {getSortIcon('classification')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('confidence')}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 select-none"
                  >
                    <div className="flex items-center space-x-1">
                      <span>Confidence</span>
                      {getSortIcon('confidence')}
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredResults.map((result, index) => (
                  <React.Fragment key={index}>
                    <tr className={`hover:bg-gray-50 ${index === filteredResults.length - 1 && isStreaming ? 'bg-indigo-50' : ''}`}>
                      <td className="px-4 py-3 text-sm text-gray-500">{index + 1}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{result.date}</td>
                      <td className="px-4 py-3 text-sm text-gray-900 max-w-[150px] truncate">
                        {result.company}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900 max-w-[200px] truncate">
                        {result.subject}
                      </td>
                      <td className="px-4 py-3">
                        <CategoryBadge category={result.classification} />
                      </td>
                      <td className="px-4 py-3">
                        <ConfidenceBar confidence={result.confidence} />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleRow(index)}
                          className="text-indigo-600 hover:text-indigo-900 p-1"
                        >
                          {expandedRows[index] ? (
                            <ChevronUp className="h-5 w-5" />
                          ) : (
                            <ChevronDown className="h-5 w-5" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {expandedRows[index] && (
                      <tr className="bg-gray-50">
                        <td colSpan={7} className="px-4 py-4">
                          <div className="space-y-3">
                            <div>
                              <strong className="text-gray-700">Email:</strong>
                              <span className="ml-2 text-gray-600">{result.sender_email}</span>
                            </div>
                            <div>
                              <strong className="text-gray-700">Reasoning:</strong>
                              <p className="mt-1 text-gray-600 bg-white p-3 rounded border border-gray-200">
                                {result.reasoning}
                              </p>
                            </div>
                            <div>
                              <strong className="text-gray-700">Email Content:</strong>
                              <p className="mt-1 text-gray-600 bg-white p-3 rounded border border-gray-200 max-h-48 overflow-y-auto text-sm font-mono whitespace-pre-wrap">
                                {result.email_text}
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
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <div className="flex items-center space-x-3">
                <FileSpreadsheet className="h-6 w-6 text-green-600" />
                <h2 className="text-xl font-semibold text-gray-900">
                  Classified Emails Spreadsheet
                </h2>
                <span className="px-2 py-1 bg-gray-100 text-gray-600 text-sm rounded">
                  {filteredResults.length} rows
                  {selectedCategories.length > 0 && ` (filtered from ${bulkResults.length})`}
                </span>
                {selectedCategories.length > 0 && (
                  <div className="flex items-center space-x-1">
                    <Filter className="h-4 w-4 text-indigo-600" />
                    <span className="text-sm text-indigo-600">
                      {selectedCategories.join(', ')}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={handleDownloadCSV}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>Download CSV {selectedCategories.length > 0 && '(Filtered)'}</span>
                </button>
                <button
                  onClick={handleDownloadExcel}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 transition-colors text-sm"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Download Excel {selectedCategories.length > 0 && '(Filtered)'}</span>
                </button>
                <button
                  onClick={() => setShowSpreadsheet(false)}
                  className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Spreadsheet View */}
            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse">
                <thead className="bg-gray-100 sticky top-0">
                  <tr>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100">
                      #
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[100px]">
                      Date
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[150px]">
                      Company
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[120px]">
                      Contact
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[200px]">
                      Subject
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[180px]">
                      Email
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[140px]">
                      Classification
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[100px]">
                      Confidence
                    </th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-xs font-semibold text-gray-700 bg-gray-100 min-w-[300px]">
                      Reasoning
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((result, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-600">
                        {index + 1}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">
                        {result.date || '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">
                        {result.company || '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">
                        {result.contact || '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">
                        {result.subject || '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900 font-mono text-xs">
                        {result.sender_email || '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm">
                        <CategoryBadge category={result.classification} />
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">
                        {result.confidence ? `${Math.round(result.confidence * 100)}%` : '-'}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm text-gray-700">
                        {result.reasoning || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between p-4 border-t border-gray-200 bg-gray-50">
              <div className="text-sm text-gray-600">
                {selectedCategories.length > 0 ? (
                  <span>
                    Showing <strong>{filteredResults.length}</strong> of {bulkResults.length} classified emails
                    {selectedCategories.length > 0 && (
                      <span className="ml-2 text-indigo-600">
                        (Filtered: {selectedCategories.join(', ')})
                      </span>
                    )}
                  </span>
                ) : (
                  <span>Showing all {bulkResults.length} classified emails</span>
                )}
              </div>
              <button
                onClick={() => setShowSpreadsheet(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
