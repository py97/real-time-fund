'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const pad2 = (v) => String(v).padStart(2, '0');

function parseOcrText(text) {
  const raw = String(text || '').replace(/[，]/g, ',');
  let date = null;
  const dateMatch = raw.match(/(20\d{2})\s*[-–—/.年]\s*(\d{1,2})\s*[-–—/.月]\s*(\d{1,2})/);
  if (dateMatch) {
    const y = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const d = Number(dateMatch[3]);
    if (y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      date = `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  const amountCandidates = [];
  const amountPattern = /(?:[¥￥]\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{2})/g;
  let match;
  while ((match = amountPattern.exec(raw)) !== null) {
    const value = Number(String(match[1]).replace(/,/g, ''));
    if (Number.isFinite(value) && value > 0) amountCandidates.push(value);
  }
  const prefixed = raw.match(/[¥￥]\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  const amount = prefixed
    ? Number(String(prefixed[1]).replace(/,/g, ''))
    : amountCandidates.length
      ? Math.max(...amountCandidates)
      : null;

  const isDca = /定投/.test(raw);
  const type = /减仓|卖出|赎回/.test(raw) ? 'sell' : 'buy';

  return { date, amount, type, isDca };
}

async function prepareImage(file, targetWidth = 1400) {
  try {
    if (typeof createImageBitmap !== 'function') return file;
    const bitmap = await createImageBitmap(file);
    if (bitmap.width === targetWidth) {
      bitmap.close?.();
      return file;
    }
    const scale = targetWidth / bitmap.width;
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    return blob || file;
  } catch {
    return file;
  }
}

export default function TxImageImportModal({ fund, onClose, onRecognized }) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const pickFile = () => {
    if (!busy) inputRef.current?.click();
  };

  const handleFiles = async (files) => {
    const file = files?.[0];
    if (!file || busy) return;
    if (!String(file.type || '').startsWith('image/')) {
      setError('请选择图片文件');
      return;
    }

    setError('');
    setBusy(true);
    const url = URL.createObjectURL(file);
    setPreview(url);

    let worker = null;
    try {
      const { getOcrWorker, terminateOcrWorker } = await import('../lib/ocr');
      worker = await getOcrWorker('eng');
      const prepared = await prepareImage(file);
      let timer = null;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('OCR_TIMEOUT')), 45000);
      });
      let result;
      try {
        result = await Promise.race([worker.recognize(prepared), timeout]);
      } finally {
        if (timer) clearTimeout(timer);
      }
      const parsed = parseOcrText(result?.data?.text || '');
      if (!parsed.amount) {
        setError('未识别到交易金额，请换一张更清晰的截图，或手动添加记录');
        return;
      }
      const today = new Date().toISOString().split('T')[0];
      onRecognized?.({
        date: parsed.date || today,
        amount: parsed.amount,
        type: parsed.type,
        isDca: parsed.isDca,
        source: 'image'
      });
    } catch (e) {
      if (String(e?.message || '').includes('OCR_TIMEOUT')) {
        try {
          const { terminateOcrWorker } = await import('../lib/ocr');
          await terminateOcrWorker();
        } catch {
          // ignore
        }
        setError('图片识别超时，请换一张更小、更清晰的截图');
      } else {
        setError('图片识别失败，请重试或手动添加记录');
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (event) => {
    event.preventDefault();
    setDragOver(false);
    handleFiles(event.dataTransfer?.files);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose?.()}>
      <DialogContent
        showCloseButton={false}
        className="glass card modal tx-img-modal"
        overlayClassName="modal-overlay"
        overlayStyle={{ zIndex: 10000 }}
        style={{ maxWidth: 460, width: '92vw', zIndex: 10001, padding: 0 }}
        onPointerDownOutside={(event) => {
          if (busy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogTitle className="sr-only">选择交易记录截图</DialogTitle>

        <div className="tx-img-head">
          <div className="tx-img-head-left">
            <span className="tx-img-head-icon">
              <Camera width={20} height={20} strokeWidth={1.8} />
            </span>
            <div>
              <div className="tx-img-title">选择交易记录截图</div>
              <div className="tx-img-sub">
                {fund?.name}
                {fund?.code ? ` · ${fund.code}` : ''}
              </div>
            </div>
          </div>
          <button type="button" className="icon-button tx-img-close" onClick={onClose} aria-label="关闭" disabled={busy}>
            <X width={20} height={20} strokeWidth={1.8} />
          </button>
        </div>

        <div className="tx-img-body">
          <p className="tx-img-desc">从相册选择一张交易记录截图，自动识别买卖方向、金额与日期，识别后仍可手动确认修改。</p>

          <button
            type="button"
            className={`tx-img-drop ${dragOver ? 'over' : ''}`}
            onClick={pickFile}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            disabled={busy}
          >
            {preview ? (
              <img src={preview} alt="交易记录截图预览" className="tx-img-preview" />
            ) : (
              <>
                <ImagePlus width={28} height={28} strokeWidth={1.6} />
                <span>拖拽图片到此处，或点击选择</span>
                <small>支持 JPG / PNG / WebP，本地识别，不上传原图</small>
              </>
            )}
            {busy && (
              <span className="tx-img-busy">
                <Loader2 width={20} height={20} className="tx-img-spin" />
                正在识别截图...
              </span>
            )}
          </button>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => handleFiles(event.target.files)}
          />

          {error && <div className="tx-img-error">{error}</div>}
          <div className="tx-img-note">识别结果只用于预填表单，不会直接写入交易记录；请核对日期和金额后手动确认。</div>
        </div>

        <div className="tx-img-foot">
          <Button type="button" variant="secondary" size="lg" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="button" variant="default" size="lg" onClick={pickFile} disabled={busy}>
            选择图片
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
