export function Footer() {
  return (
    <footer className="border-t border-surface-border bg-surface-card">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-6 sm:flex-row sm:justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- simple static logo, varying aspect ratio */}
          <img src="/logos/snr.png" alt="SNR Sons Trust" className="h-8 w-auto object-contain" />
          <p className="text-xs text-text-secondary">
            Sri Ramakrishna Institute of Technology is an{" "}
            <span className="font-medium text-text-primary">SNR Sons Trust</span> institution.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <p className="text-xs text-text-secondary">Designed &amp; developed by students of</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- simple static logo, varying aspect ratio */}
          <img src="/logos/asme.png" alt="ASME SRIT Student Section" className="h-7 w-auto object-contain" />
          {/* eslint-disable-next-line @next/next/no-img-element -- simple static logo, varying aspect ratio */}
          <img src="/logos/hive.png" alt="HIVE — Hub for Innovation and Entrepreneurship" className="h-5 w-auto object-contain" />
        </div>
      </div>
    </footer>
  );
}
