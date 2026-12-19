type P = { size?: number; filled?: boolean };

const S = ({ size = 24, children, filled }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 0 : 1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const IHome = (p: P) =>
  p.filled ? (
    <S {...p}><path d="M11.3 2.6a1 1 0 0 1 1.4 0l8.6 8.2c.6.6.2 1.7-.7 1.7H19v7.5a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H6.5A1.5 1.5 0 0 1 5 20v-7.5H3.4c-.9 0-1.3-1.1-.7-1.7z" /></S>
  ) : (
    <S {...p}><path d="M3 11.5 12 3l9 8.5" /><path d="M5.5 10v10h13V10" /><path d="M9.5 20v-6h5v6" /></S>
  );
export const IWallet = (p: P) =>
  p.filled ? (
    <S {...p}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H18a1 1 0 0 1 0 2H6.5a.5.5 0 0 0 0 1H19a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm12 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3" /></S>
  ) : (
    <S {...p}><path d="M18 4H6.5a2 2 0 0 0 0 4H19a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V6" /><circle cx="16" cy="14" r="1.3" /></S>
  );
export const IReceipt = (p: P) =>
  p.filled ? (
    <S {...p}><path d="M5 3.5A1.5 1.5 0 0 1 6.5 2h11A1.5 1.5 0 0 1 19 3.5V21l-2.3-1.4-2.3 1.4-2.4-1.4-2.4 1.4-2.3-1.4L5 21zM8.5 7a1 1 0 0 0 0 2h7a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h7a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h4a1 1 0 0 0 0-2z" /></S>
  ) : (
    <S {...p}><path d="M6 3h12v18l-2.4-1.5L13.2 21l-2.4-1.5L8.4 21 6 19.5z" /><path d="M9 8h6M9 12h6M9 16h3.5" /></S>
  );
export const IChart = (p: P) =>
  p.filled ? (
    <S {...p}><path d="M4 3a1 1 0 0 1 1 1v15h15a1 1 0 0 1 0 2H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1m4 9a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-3 0v-3A1.5 1.5 0 0 1 8 12m4.5-4A1.5 1.5 0 0 1 14 9.5v7a1.5 1.5 0 0 1-3 0v-7A1.5 1.5 0 0 1 12.5 8M17 5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0v-10A1.5 1.5 0 0 1 17 5" /></S>
  ) : (
    <S {...p}><path d="M4 4v16h16" /><path d="M8 16v-3M12.5 16V9.5M17 16V6.5" /></S>
  );
export const IMore = (p: P) =>
  p.filled ? (
    <S {...p}><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></S>
  ) : (
    <S {...p}><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></S>
  );
export const IPlus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IBack = (p: P) => <S {...p}><path d="M15 5l-7 7 7 7" /></S>;
export const IChev = (p: P) => <S {...p}><path d="M9 5l7 7-7 7" /></S>;
export const IClose = (p: P) => <S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const ICamera = (p: P) => <S {...p}><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></S>;
export const IUpload = (p: P) => <S {...p}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M5 15v5h14v-5" /></S>;
export const ISale = (p: P) => <S {...p}><path d="M4 7h16l-1.5 12h-13z" /><path d="M9 7a3 3 0 0 1 6 0" /></S>;
export const ISpend = (p: P) => <S {...p}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h3" /></S>;
export const IDots = (p: P) => <S {...p}><path d="M5 7h14M5 12h14M5 17h9" /></S>;
export const IUsers = (p: P) => <S {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.3 3-5 6-5s5.4 1.7 6 5" /><path d="M16 4.5a3 3 0 0 1 0 6M18 15c1.6.6 2.7 2.2 3 5" /></S>;
export const ICheck = (p: P) => <S {...p}><path d="M5 12.5 10 17l9-10" /></S>;
export const IRefresh = (p: P) => <S {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></S>;
export const IShare = (p: P) => <S {...p}><path d="M12 3v12M8 7l4-4 4 4" /><path d="M5 12v8h14v-8" /></S>;
export const ILogo = (p: P) => (
  <svg width={p.size || 40} height={p.size || 40} viewBox="0 0 48 48" aria-hidden="true">
    <rect x="9" y="8" width="30" height="34" rx="5" fill="none" stroke="currentColor" strokeWidth="3.2" />
    <path d="M16 18h16M16 25h16M16 32h9" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="35" cy="34" r="7" fill="#F5C451" />
    <path d="M32 34.2l2.1 2 4-4.2" fill="none" stroke="#0E6B4E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
