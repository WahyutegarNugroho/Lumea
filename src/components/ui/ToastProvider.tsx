import { Toaster } from 'react-hot-toast';

export function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      toastOptions={{
        className:
          'font-sans font-medium text-sm rounded-2xl px-4 py-3 shadow-lg',
        duration: 3000,
        style: {
          background: 'var(--m3-inverse-surface)',
          color: 'var(--m3-inverse-on-surface)',
        },
      }}
    />
  );
}
