/**
 * File icon and type resolver for documents (PDF, DOCX, TXT, MD, CSV, etc.).
 */

export interface FileTypeInfo {
  icon: string;
  color: string;
  bgColor: string;
  label: string;
  extension: string;
}

export function getFileTypeInfo(filenameOrType?: string): FileTypeInfo {
  if (!filenameOrType) {
    return {
      icon: 'file-document-outline',
      color: '#6366F1',
      bgColor: 'rgba(99, 102, 241, 0.14)',
      label: 'FILE',
      extension: '',
    };
  }

  const clean = filenameOrType.toLowerCase().trim();
  const ext = clean.includes('.') ? clean.split('.').pop() || '' : clean;

  switch (ext) {
    case 'pdf':
      return {
        icon: 'file-pdf-box',
        color: '#EF4444',
        bgColor: 'rgba(239, 68, 68, 0.14)',
        label: 'PDF',
        extension: 'pdf',
      };
    case 'doc':
    case 'docx':
    case 'word':
      return {
        icon: 'file-word-box',
        color: '#2563EB',
        bgColor: 'rgba(37, 99, 235, 0.14)',
        label: 'DOCX',
        extension: ext,
      };
    case 'txt':
    case 'text':
      return {
        icon: 'file-document-outline',
        color: '#06B6D4',
        bgColor: 'rgba(6, 182, 212, 0.14)',
        label: 'TXT',
        extension: 'txt',
      };
    case 'md':
    case 'markdown':
      return {
        icon: 'language-markdown',
        color: '#8B5CF6',
        bgColor: 'rgba(139, 92, 246, 0.14)',
        label: 'MD',
        extension: 'md',
      };
    case 'csv':
    case 'xls':
    case 'xlsx':
    case 'excel':
      return {
        icon: 'file-excel-box',
        color: '#10B981',
        bgColor: 'rgba(16, 185, 129, 0.14)',
        label: ext.toUpperCase(),
        extension: ext,
      };
    case 'ppt':
    case 'pptx':
    case 'powerpoint':
      return {
        icon: 'file-powerpoint-box',
        color: '#F97316',
        bgColor: 'rgba(249, 115, 22, 0.14)',
        label: 'PPT',
        extension: ext,
      };
    case 'jpg':
    case 'jpeg':
    case 'png':
    case 'webp':
    case 'image':
      return {
        icon: 'file-image',
        color: '#EC4899',
        bgColor: 'rgba(236, 72, 153, 0.14)',
        label: 'IMG',
        extension: ext,
      };
    case 'json':
    case 'js':
    case 'ts':
    case 'py':
    case 'cpp':
    case 'c':
      return {
        icon: 'file-code',
        color: '#F59E0B',
        bgColor: 'rgba(245, 158, 11, 0.14)',
        label: ext.toUpperCase(),
        extension: ext,
      };
    default:
      return {
        icon: 'file-document-outline',
        color: '#6366F1',
        bgColor: 'rgba(99, 102, 241, 0.14)',
        label: ext ? ext.toUpperCase().slice(0, 4) : 'FILE',
        extension: ext,
      };
  }
}
