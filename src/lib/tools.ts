import { 
	type LucideIcon,
	Combine, 
	Scissors, 
	RotateCw, 
	Stamp, 
	FileImage, 
	Image as ImageIcon, 
	ArrowDownCircle,
	Shrink, 
	Maximize,
	Crop, 
	RefreshCw, 
	QrCode,
	Eraser,
	Zap,
	Hash, 
	CaseSensitive, 
	StickyNote, 
	FileJson, 
	Lock, 
	Link, 
	Fingerprint,
	Columns2,
	Palette,
	FileCode,
	ScanText,
	Database,
	FileText,
	LayoutGrid,
	Braces,
	Barcode,
	KeyRound
} from 'lucide-react';

export interface ToolDefinition {
	id: string;
	title: string;
	description: string;
	href: string;
	category: 'pdf' | 'image' | 'text' | 'dev';
	icon: LucideIcon;
	isExternal?: boolean;
	engine?: string;
}

export const ALL_TOOLS: ToolDefinition[] = [
	// PDF
	{ id: 'organize', title: 'Organize PDF', description: 'Reorder or delete PDF pages.', href: '/pdf/organize', category: 'pdf', icon: LayoutGrid, engine: 'PDF-Lib WASM' },
	{ id: 'merge', title: 'Merge PDF', description: 'Combine multiple PDF files into one.', href: '/pdf/merge', category: 'pdf', icon: Combine, engine: 'PDF-Lib WASM' },
	{ id: 'split', title: 'Split PDF', description: 'Extract pages from your PDF.', href: '/pdf/split', category: 'pdf', icon: Scissors, engine: 'PDF-Lib WASM' },
	{ id: 'rotate', title: 'Rotate PDF', description: 'Rotate PDF pages permanently.', href: '/pdf/rotate', category: 'pdf', icon: RotateCw, engine: 'PDF-Lib WASM' },
	{ id: 'watermark', title: 'Watermark PDF', description: 'Add text watermark to PDF.', href: '/pdf/watermark', category: 'pdf', icon: Stamp, engine: 'PDF-Lib WASM' },
	{ id: 'word-to-pdf', title: 'Word to PDF', description: 'Convert Word to PDF document.', href: '/pdf/word-to-pdf', category: 'pdf', icon: FileText, engine: 'Mammoth & jsPDF' },
	{ id: 'excel-to-pdf', title: 'Excel to PDF', description: 'Convert Excel to PDF document.', href: '/pdf/excel-to-pdf', category: 'pdf', icon: FileText, isExternal: true, engine: 'SheetJS & jsPDF' },
	{ id: 'pdf-to-excel', title: 'PDF to Excel', description: 'Convert PDF to editable Excel spreadsheet.', href: '/pdf/pdf-to-excel', category: 'pdf', icon: Database, isExternal: true, engine: 'PDF.js & SheetJS' },
	{ id: 'jpg-to-pdf', title: 'JPG to PDF', description: 'Convert images to PDF.', href: '/pdf/jpg-to-pdf', category: 'pdf', icon: FileImage, engine: 'jsPDF Engine' },
	{ id: 'pdf-to-jpg', title: 'PDF to JPG', description: 'Extract pages as JPG images.', href: '/pdf/pdf-to-jpg', category: 'pdf', icon: ImageIcon, engine: 'PDF.js Canvas' },
	{ id: 'pdf-to-word', title: 'PDF to Word', description: 'Convert PDF to Word document.', href: '/pdf/pdf-to-word', category: 'pdf', icon: FileCode, isExternal: true, engine: 'PDF.js & docx' },
	{ id: 'pdf-compressor', title: 'Compress PDF', description: 'Reduce PDF file size.', href: '/pdf/pdf-compressor', category: 'pdf', icon: ArrowDownCircle, engine: 'PDF-Lib Stream' },
	
	// Image
	{ id: 'compressor', title: 'Image Compressor', description: 'Reduce image file size.', href: '/image/compressor', category: 'image', icon: Shrink, engine: 'Browser Compression' },
	{ id: 'background-remover', title: 'Background Remover', description: 'Isolate subjects and erase photo backgrounds locally via MediaPipe.', href: '/image/background-remover', category: 'image', icon: Eraser, engine: 'MediaPipe WebGL' },
	{ id: 'vectorizer', title: 'SVG Vectorizer', description: 'Convert images to clean SVG.', href: '/image/vectorizer', category: 'image', icon: Zap, engine: 'ImageTracer WASM' },
	{ id: 'resizer', title: 'Image Resizer', description: 'Change image dimensions.', href: '/image/resizer', category: 'image', icon: Maximize, engine: 'HTML5 Canvas' },
	{ id: 'cropper', title: 'Image Cropper', description: 'Crop and rotate images.', href: '/image/cropper', category: 'image', icon: Crop, engine: 'HTML5 Canvas' },
	{ id: 'converter', title: 'Format Converter', description: 'Convert JPG, PNG, WebP, and ICO images.', href: '/image/converter', category: 'image', icon: RefreshCw, engine: 'OffscreenCanvas' },
	{ id: 'svg-to-png', title: 'SVG to PNG', description: 'Convert SVG to PNG image.', href: '/image/svg-to-png', category: 'image', icon: ImageIcon, engine: 'Vector Canvas' },
	{ id: 'qr-generator', title: 'QR Generator', description: 'Create custom QR codes.', href: '/image/qr-generator', category: 'image', icon: QrCode, engine: 'QRCode Engine' },
	{ id: 'barcode-generator', title: 'Barcode Generator', description: 'Create various barcode types.', href: '/image/barcode-generator', category: 'image', icon: Barcode, engine: 'bwip-js Engine' },
	{ id: 'ocr', title: 'Image to Text', description: 'Extract text from images.', href: '/image/ocr', category: 'image', icon: ScanText, engine: 'Tesseract.js Worker' },
	{ id: 'image-to-base64', title: 'Image to Base64', description: 'Convert images to Data URI, Raw Base64, HTML img, and CSS snippets.', href: '/image/image-to-base64', category: 'image', icon: FileCode, engine: 'FileReader Web API' },
	
	// Text
	{ id: 'word-counter', title: 'Word Counter', description: 'Count words and characters.', href: '/text/word-counter', category: 'text', icon: Hash, engine: 'Intl.Segmenter' },
	{ id: 'case-converter', title: 'Case Converter', description: 'Change text casing.', href: '/text/case-converter', category: 'text', icon: CaseSensitive, engine: 'RegExp Engine' },
	{ id: 'lorem-ipsum', title: 'Lorem Ipsum', description: 'Generate placeholder text.', href: '/text/lorem-ipsum', category: 'text', icon: StickyNote, engine: 'Local Generator' },
	{ id: 'markdown', title: 'Markdown Editor', description: 'Real-time markdown editing.', href: '/text/markdown', category: 'text', icon: FileCode, engine: 'Marked & DOMPurify' },
	
	// Dev
	{ id: 'json-formatter', title: 'JSON Formatter', description: 'Format and minify JSON.', href: '/dev/json-formatter', category: 'dev', icon: FileJson, engine: 'V8 JSON Engine' },
	{ id: 'code-formatter', title: 'Code Formatter', description: 'Beautify HTML, CSS, JS code.', href: '/dev/code-formatter', category: 'dev', icon: Braces, engine: 'Prettier WASM' },
	{ id: 'base64', title: 'Base64 Tool', description: 'Encode/decode Base64.', href: '/dev/base64', category: 'dev', icon: Lock, engine: 'Web Crypto API' },
	{ id: 'aes-crypto', title: 'AES Encrypt / Decrypt', description: 'Encrypt and decrypt text with 256-bit AES-GCM locally.', href: '/dev/aes-crypto', category: 'dev', icon: KeyRound, engine: 'Web Crypto AES-GCM' },
	{ id: 'password-generator', title: 'Password Generator', description: 'Secure random passwords.', href: '/dev/password-generator', category: 'dev', icon: Lock, engine: 'crypto.getRandomValues' },
	{ id: 'url-tool', title: 'URL Tool', description: 'Encode/decode URLs.', href: '/dev/url-tool', category: 'dev', icon: Link, engine: 'Web URL API' },
	{ id: 'uuid-generator', title: 'UUID Generator', description: 'Generate UUID v4.', href: '/dev/uuid-generator', category: 'dev', icon: Fingerprint, engine: 'crypto.randomUUID' },
	{ id: 'diff-checker', title: 'Diff Checker', description: 'Compare two texts.', href: '/dev/diff-checker', category: 'dev', icon: Columns2, engine: 'Diff Algorithm' },
	{ id: 'color-picker', title: 'Color Picker', description: 'Pick and convert colors.', href: '/dev/color-picker', category: 'dev', icon: Palette, engine: 'EyeDropper API' },
];
