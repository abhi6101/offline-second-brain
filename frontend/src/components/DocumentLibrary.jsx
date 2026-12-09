import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Upload, FileText, Trash2, RefreshCw, CheckCircle2, AlertCircle, Layers } from 'lucide-react';

export default function DocumentLibrary() {
  const [documents, setDocuments] = useState([]);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState(null);
  const [duplicateAlert, setDuplicateAlert] = useState(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    try {
      const res = await api.get('/documents');
      setDocuments(res.data.documents || []);
    } catch (err) {
      console.error('Failed to load documents:', err);
    }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;
    const lower = selected.name.toLowerCase();
    const isSupported =
      lower.endsWith('.pdf') ||
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp');
    if (isSupported) {
      setFile(selected);
      setMessage(null);
      setDuplicateAlert(null);
    } else {
      setMessage({ type: 'error', text: 'Please select a valid PDF or note image (PNG, JPG, WEBP).' });
    }
  };

  const executeUpload = async (forceReindex = false) => {
    if (!file || uploading) return;

    setUploading(true);
    setMessage(null);
    setDuplicateAlert(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const url = forceReindex ? '/documents/upload?forceReindex=true' : '/documents/upload';
      const res = await api.post(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = res.data.document;
      setMessage({
        type: 'success',
        text: `Successfully ${forceReindex ? 're-indexed' : 'ingested'} "${doc.fileName}"! Extracted ${doc.pageCount} pages and ${doc.chunkCount} vector chunks.`,
      });
      setFile(null);
      loadDocuments();
    } catch (err) {
      if (err.response?.status === 409) {
        setDuplicateAlert({
          message: err.response.data.message || 'Duplicate PDF detected.',
          fileName: err.response.data.fileName || file.name,
          uploadedAt: err.response.data.uploadedAt,
        });
      } else {
        setMessage({
          type: 'error',
          text: err.response?.data?.message || 'Failed to ingest PDF.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = (e) => {
    e.preventDefault();
    executeUpload(false);
  };

  const handleDelete = async (docId, fileName) => {
    if (!window.confirm(`Delete document "${fileName}" and all associated vector embeddings?`)) return;

    try {
      await api.delete(`/documents/${docId}`);
      loadDocuments();
    } catch (err) {
      alert('Failed to delete document.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-6 space-y-6">
      {/* Upload Box */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
            <Upload className="w-4 h-4 text-blue-400" />
            Upload PDF Study Notes
          </h2>
          <p className="text-xs text-slate-400">
            Page-by-page extraction via Apache PDFBox. Preserves exact page coordinates for grounding & clickable citations.
          </p>
        </div>

        {message && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              message.type === 'success'
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                : 'bg-red-500/10 border border-red-500/30 text-red-400'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {duplicateAlert && (
          <div className="p-4 rounded-xl text-xs bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-300">Duplicate PDF Detected (SHA-256 Checksum Match)</p>
                <p className="text-slate-300">
                  An identical copy of <strong>"{duplicateAlert.fileName}"</strong> has already been indexed in your vault.
                  Re-indexing will overwrite the existing vector embeddings and refresh all page coordinates.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pl-7">
              <button
                type="button"
                onClick={() => executeUpload(true)}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium text-xs transition shadow-sm"
              >
                Force Re-index Document
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateAlert(null);
                  setFile(null);
                }}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleUpload} className="space-y-4">
          <label className="border-2 border-dashed border-slate-800 hover:border-blue-500/50 rounded-2xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer transition bg-slate-950/40">
            <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-xs font-medium text-slate-300">
              {file ? file.name : 'Click or drag & drop PDF notes or handwritten images here'}
            </p>
            <span className="text-[11px] text-slate-500 font-mono">
              {file ? `${Math.round(file.size / 1024)} KB` : 'Supports .pdf (including scanned/handwritten) and .png / .jpg / .webp'}
            </span>
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*" onChange={handleFileChange} className="hidden" />
          </label>

          {uploading && (
            <div className="space-y-2">
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full w-2/3 animate-pulse rounded-full" />
              </div>
              <p className="text-[11px] text-center text-blue-400">
                Extracting pages via PDFBox and generating local embeddings via Ollama...
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!file || uploading}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition shadow-lg shadow-blue-600/20"
            >
              {uploading ? 'Ingesting PDF...' : 'Ingest Document'}
            </button>
          </div>
        </form>
      </div>

      {/* Documents Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">Your Document Vault</h3>
            <span className="text-xs text-slate-500">({documents.length} files)</span>
          </div>
          <button
            onClick={loadDocuments}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3">File Name</th>
                <th className="p-3">Pages</th>
                <th className="p-3">Vector Chunks</th>
                <th className="p-3">Size</th>
                <th className="p-3">Uploaded</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 text-xs">
                    No documents uploaded yet. Upload your first PDF above.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-medium text-slate-200 flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                      <span className="truncate max-w-xs">{doc.fileName}</span>
                    </td>
                    <td className="p-3 text-slate-400 font-mono">{doc.pageCount}</td>
                    <td className="p-3 text-slate-400 font-mono">{doc.chunkCount}</td>
                    <td className="p-3 text-slate-500 font-mono">
                      {Math.round(doc.fileSize / 1024)} KB
                    </td>
                    <td className="p-3 text-slate-500">
                      {new Date(doc.uploadedAt).toLocaleDateString()}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleDelete(doc.id, doc.fileName)}
                        className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition"
                        title="Delete document and chunks"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
