import React, { useEffect, useState, useCallback } from 'react';
import { useApi } from '../hooks/useApi.ts';
import FileUploader from '../components/FileUploader.tsx';

const s: Record<string, React.CSSProperties> = {
  page: { maxWidth: 800 },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 24 },
  slots: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: 16,
    marginBottom: 32,
  },
  slot: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  slotTitle: { fontSize: 14, fontWeight: 600 },
  slotDesc: { fontSize: 12, color: 'var(--text-muted)' },
  fileInfo: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px 12px',
    background: 'var(--bg-input)',
    borderRadius: 'var(--radius-sm)',
    fontSize: 13,
  },
  deleteBtn: {
    background: 'transparent',
    border: 'none',
    color: 'var(--status-fail)',
    fontSize: 12,
    cursor: 'pointer',
  },
  section: { marginBottom: 32 },
  sectionTitle: { fontSize: 16, fontWeight: 600, marginBottom: 12 },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: 13,
  },
  th: {
    textAlign: 'left' as const,
    padding: '8px 12px',
    borderBottom: '1px solid var(--border-color)',
    color: 'var(--text-muted)',
    fontWeight: 500,
  },
  td: {
    padding: '8px 12px',
    borderBottom: '1px solid var(--border-color)',
    color: 'var(--text-secondary)',
  },
};

interface AssetFile {
  name: string;
  size: number;
  modified: string;
  type: string;
}

const EXPECTED_FILES = [
  { key: 'figmaCSS', name: 'css-obtained-from-figma.css', label: 'CSS de Figma', desc: 'Exportación CSS del diseño en Figma', accept: '.css' },
  { key: 'designSystem', name: 'design-systems-properties.json', label: 'JSON Design System', desc: 'Tokens DS (colores, fuentes, espaciado)', accept: '.json' },
  { key: 'figmaImage', name: 'captura-leads-figma.png', label: 'Imagen de Figma', desc: 'Captura de pantalla del diseño en Figma', accept: '.png,.jpg,.jpeg' },
];

export default function AssetsPage() {
  const api = useApi();
  const [files, setFiles] = useState<AssetFile[]>([]);

  const load = useCallback(() => {
    api.get<AssetFile[]>('/assets').then(setFiles).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  const uploadFile = async (file: File) => {
    await api.upload('/assets/upload', file);
    load();
  };

  const deleteFile = async (name: string) => {
    await api.del(`/assets/${encodeURIComponent(name)}`);
    load();
  };

  const fileMap = new Map(files.map(f => [f.name, f]));

  return (
    <div style={s.page}>
      <div style={s.title}>Archivos</div>

      <div style={s.slots}>
        {EXPECTED_FILES.map(slot => {
          const existing = fileMap.get(slot.name);
          return (
            <div key={slot.key} style={s.slot}>
              <div style={s.slotTitle}>{slot.label}</div>
              <div style={s.slotDesc}>{slot.desc}</div>
              {existing ? (
                <div style={s.fileInfo}>
                  <span>{slot.name}</span>
                  <button style={s.deleteBtn} onClick={() => deleteFile(slot.name)}>Quitar</button>
                </div>
              ) : (
                <FileUploader
                  accept={slot.accept}
                  label={`Subir ${slot.label}`}
                  onUpload={uploadFile}
                />
              )}
            </div>
          );
        })}
      </div>

      <div style={s.section}>
        <div style={s.sectionTitle}>Todos los archivos en cargados</div>
        {files.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>No se encontraron archivos</div>
        ) : (
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Nombre</th>
                <th style={s.th}>Tamaño</th>
                <th style={s.th}>Modificado</th>
                <th style={s.th}></th>
              </tr>
            </thead>
            <tbody>
              {files.map(f => (
                <tr key={f.name}>
                  <td style={s.td}>{f.name}</td>
                  <td style={s.td}>{(f.size / 1024).toFixed(1)} KB</td>
                  <td style={s.td}>{new Date(f.modified).toLocaleString()}</td>
                  <td style={s.td}>
                    <button style={s.deleteBtn} onClick={() => deleteFile(f.name)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={s.section}>
        <div style={s.sectionTitle}>Subir Archivo Adicional</div>
        <FileUploader onUpload={uploadFile} />
      </div>
    </div>
  );
}
