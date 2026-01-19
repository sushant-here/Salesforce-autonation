import axios from 'axios'

const API_BASE = '/api/v1'

const api = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
})

// Health check
export const checkHealth = () => api.get('/health')

// Get categories
export const getCategories = () => api.get('/categories')

// Flow 1: Classification
export const classifySingleEmail = (data) => api.post('/classify', data)

export const classifyBulkEmails = (emails) => api.post('/classify/bulk', { emails })

export const classifyCSV = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/classify/csv', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// Streaming CSV Classification
export const classifyCSVStream = (file, onResult, onProgress, onComplete, onError) => {
  const formData = new FormData()
  formData.append('file', file)

  return fetch(`${API_BASE}/classify/csv/stream`, {
    method: 'POST',
    body: formData
  }).then(response => {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    function processStream({ done, value }) {
      if (done) {
        return
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.slice(5).trim())

            if (data.result) {
              onResult(data.result)
              if (onProgress) {
                onProgress(data.processed, data.total)
              }
            } else if (data.message && data.total) {
              // Start event
              if (onProgress) {
                onProgress(0, data.total)
              }
            } else if (data.message && data.processed !== undefined) {
              // Complete event
              if (onComplete) {
                onComplete(data.processed, data.total)
              }
            }
          } catch (e) {
            // Ignore parse errors for non-JSON lines
          }
        }
      }

      return reader.read().then(processStream)
    }

    return reader.read().then(processStream)
  }).catch(err => {
    if (onError) {
      onError(err.message || 'Stream error')
    }
  })
}

// Flow 2: Referral Extraction
export const extractReferrals = (emailText, classification = 'Referral') => {
  return api.post(`/extract-referrals?classification=${encodeURIComponent(classification)}`, {
    email_text: emailText
  })
}

export const extractReferralsBulk = (emails) => api.post('/extract-referrals/bulk', emails)

// Streaming Referral Extraction
export const extractReferralsStream = (emails, onResult, onProgress, onComplete, onError) => {
  return fetch(`${API_BASE}/extract-referrals/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(emails)
  }).then(response => {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    function processStream({ done, value }) {
      if (done) {
        return
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.slice(5).trim())

            if (data.result) {
              onResult(data.result)
              if (onProgress) {
                onProgress(data.processed, data.total)
              }
            } else if (data.error) {
              if (onError) {
                onError(data.error)
              }
            } else if (data.message && data.total && !data.processed) {
              // Start event
              if (onProgress) {
                onProgress(0, data.total)
              }
            } else if (data.message && data.processed !== undefined) {
              // Complete event
              if (onComplete) {
                onComplete(data.processed, data.total)
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      return reader.read().then(processStream)
    }

    return reader.read().then(processStream)
  }).catch(err => {
    if (onError) {
      onError(err.message || 'Stream error')
    }
  })
}

// Streamlined Flow: Classify -> Extract -> Enrich (with Apollo)
export const processLeadsStream = (file, callbacks) => {
  const { onPhase, onClassified, onExtracted, onEnriched, onComplete, onError } = callbacks
  const formData = new FormData()
  formData.append('file', file)

  return fetch(`${API_BASE}/process-leads/stream`, {
    method: 'POST',
    body: formData
  }).then(response => {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    function processStream({ done, value }) {
      if (done) return

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        if (line.startsWith('event:')) {
          // Handle event type
          continue
        }
        if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.slice(5).trim())

            // Phase change event
            if (data.phase) {
              if (onPhase) onPhase(data.phase, data.message, data.total)
            }
            // Classification result
            else if (data.classified !== undefined) {
              if (onClassified) onClassified(data.result, data.classified, data.referrals_found, data.total)
            }
            // Extraction result
            else if (data.extracted !== undefined) {
              if (onExtracted) onExtracted(data.source_company, data.referrals_extracted, data.extracted, data.total)
            }
            // Enrichment result
            else if (data.lead) {
              if (onEnriched) onEnriched(data.lead, data.enriched, data.total)
            }
            // Complete event
            else if (data.summary) {
              if (onComplete) onComplete(data.summary, data.leads)
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      return reader.read().then(processStream)
    }

    return reader.read().then(processStream)
  }).catch(err => {
    if (onError) onError(err.message || 'Stream error')
  })
}

// Single referral enrichment
export const enrichReferral = (name, organization, email, title) => {
  const params = new URLSearchParams()
  if (name) params.append('name', name)
  if (organization) params.append('organization', organization)
  if (email) params.append('email', email)
  if (title) params.append('title', title)
  return api.post(`/enrich-referral?${params.toString()}`)
}

// Export
export const exportToCSV = (data) => {
  return api.post('/export/csv', data, { responseType: 'blob' })
}

export const exportToExcel = (data) => {
  return api.post('/export/excel', data, { responseType: 'blob' })
}

// External API
export const fetchFromExternalAPI = (config) => api.post('/fetch-external', config)

// Helper to download blob
export const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export default api
