import React, { useCallback, useRef, useState } from 'react';

const style: Record<string, React.CSSProperties> = {
  dropzone: {
    border: '2px dashed var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 32,
    textAlign: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s',
    background: 'var(--bg-input)',
  },
  dropzoneActive: {
    borderColor: 'var(--accent-blue)',
    background: 'rgba(0, 67, 169, 0.1)',
  },
  label: {
    fontSize: 14,
    color: 'var(--text-secondary)',
    marginBottom: 8,
  },
  hint: {
    fontSize: 12,
    color: 'var(--text-muted)',
  },
};

interface FileUploaderProps {
  onUpload: (file: File) => Promise<void>;
  accept?: string;
  label?: string;
}

export default function FileUploader({ onUpload, accept, label }: FileUploaderProps) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await onUpload(files[0]);
    } finally {
      setUploading(false);
    }
  }, [onUpload]);

  return (
    <div
      style={{ ...style.dropzone, ...(dragging ? style.dropzoneActive : {}) }}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        style={{ display: 'none' }}
        onChange={(e) => handleFiles(e.target.files)}
      />
      <div style={style.label}>
        {uploading ? 'Subiendo...' : (label || 'Arrastra un archivo aquí o haz clic para buscar')}
      </div>
      <div style={style.hint}>
        {accept ? `Aceptados: ${accept}` : 'Cualquier tipo de archivo'}
      </div>
    </div>
  );
}
