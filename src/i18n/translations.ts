import type { AppCurrency, AppLanguage } from '../types/penty';

export interface LangOption {
  code: AppLanguage;
  nativeName: string;
  subtitle: string;
  defaultCurrency: AppCurrency;
  isDefault?: boolean;
}

export const LANGUAGE_OPTIONS: LangOption[] = [
  {
    code: 'id',
    nativeName: 'Bahasa Indonesia',
    subtitle: 'Indonesia • Indonesian',
    defaultCurrency: 'IDR',
    isDefault: true,
  },
  {
    code: 'en',
    nativeName: 'English (US)',
    subtitle: 'United States • English',
    defaultCurrency: 'USD',
  },
  {
    code: 'fr',
    nativeName: 'Français (French)',
    subtitle: 'France • French',
    defaultCurrency: 'EUR',
  },
  {
    code: 'de',
    nativeName: 'Deutsch (German)',
    subtitle: 'Germany • German',
    defaultCurrency: 'EUR',
  },
  {
    code: 'es',
    nativeName: 'Español (Spanish)',
    subtitle: 'Spain • Spanish',
    defaultCurrency: 'EUR',
  },
];

export function formatMoney(amount: number, currency: AppCurrency, hide = false): string {
  if (hide) return currency === 'IDR' ? 'Rp ••••••' : `•••• ${currency}`;
  const abs = Math.abs(Math.round(amount));
  const sign = amount < 0 ? '-' : '';
  if (currency === 'IDR') {
    return `${sign}Rp ${new Intl.NumberFormat('id-ID').format(abs)}`;
  }
  if (currency === 'USD') {
    return `${sign}$${new Intl.NumberFormat('en-US').format(abs)}`;
  }
  if (currency === 'EUR') {
    return `${sign}€${new Intl.NumberFormat('de-DE').format(abs)}`;
  }
  return `${sign}${new Intl.NumberFormat('en-US').format(abs)} AMD`;
}

export function formatShortMoney(amount: number, currency: AppCurrency, hide = false): string {
  if (hide) return '•••';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (currency === 'IDR') {
    if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
    if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
    return `${sign}Rp ${abs}`;
  }
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k ${currency}`;
  return `${sign}${abs} ${currency}`;
}

export function useT(lang: AppLanguage) {
  const isId = lang === 'id';
  return {
    isId,
    // Onboarding
    chooseLanguageTitle: isId ? 'Pilih bahasa kamu' : 'Choose your language',
    chooseLanguageSub: isId
      ? 'Kamu bisa mengganti bahasa kapan saja di Pengaturan.'
      : 'You can change your preferred language at any time in Settings.',
    localeInfo: isId
      ? 'A-wallet otomatis menyesuaikan format mata uang dan tanggal sesuai bahasamu.'
      : 'A-wallet automatically formats currency, date markers, and statements according to your locale.',
    continueBtn: isId ? 'Lanjutkan' : 'Continue',
    createAccount: isId ? 'Buat akun baru' : 'Create an account',
    createAccountSub: isId ? 'Masukkan datamu untuk mulai mencatat' : 'Enter your details to get started',
    logIn: isId ? 'Masuk' : 'Log in',
    logInSub: isId ? 'Masukkan nomor HP & PIN 4 digit kamu' : 'Enter your phone number and 4-digit PIN',
    guestMode: isId ? 'Lanjut sebagai Tamu' : 'Continue as guest',
    fullName: isId ? 'Nama lengkap' : 'Full name',
    emailAddress: isId ? 'Alamat email' : 'Email address',
    phoneNumber: isId ? 'Nomor HP' : 'Phone number',
    agreeTerms: isId
      ? 'Saya menyetujui Syarat Penggunaan dan Kebijakan Privasi'
      : 'I agree to the Terms of use and Privacy policy',
    createPinTitle: isId ? 'Buat PIN 4 digit' : 'Create a 4-digit PIN',
    createPinSub: isId
      ? 'Untuk menjaga catatan keuanganmu tetap aman.'
      : 'Keep your financial records private and secure.',
    allSetTitle: isId ? 'Semua sudah siap!' : "You're all set!",
    allSetSub: isId
      ? 'Akun A-wallet kamu sudah siap. Yuk mulai pantau setiap pengeluaranmu.'
      : "Your A-wallet account is ready. Let's start tracking where every cent goes.",
    goToHome: isId ? 'Buka Beranda' : 'Go to Home',

    // Tabs
    tabHome: isId ? 'Beranda' : 'Home',
    tabHistory: isId ? 'Riwayat' : 'History',
    tabGoals: isId ? 'Target' : 'Goals',
    tabInsights: isId ? 'Analisis' : 'Insights',
    tabProfile: isId ? 'Profil' : 'Profile',

    // Home
    greeting: isId ? 'Selamat datang,' : 'Good morning,',
    totalBalance: isId ? 'Total saldo' : 'Total balance',
    income: isId ? 'Pemasukan' : 'Income',
    expenses: isId ? 'Pengeluaran' : 'Expenses',
    add: isId ? 'Catat' : 'Add',
    more: isId ? 'Lainnya' : 'More',
    details: isId ? 'Detail' : 'Details',
    thisMonth: isId ? 'Bulan ini' : 'This month',
    spendingByCategory: isId ? 'Pengeluaran per kategori' : 'Spending by category',
    recentTransactions: isId ? 'Transaksi terbaru' : 'Recent transactions',
    setFirstBudget: isId ? 'Atur anggaran pertamamu' : 'Set your first budget',
    setFirstBudgetSub: isId
      ? 'Tentukan batas bulanan agar pengeluaranmu tetap terkendali.'
      : "Pick a monthly limit and we'll keep you on track.",

    // History
    historyTitle: isId ? 'Riwayat' : 'History',
    historySub: isId ? 'Semua catatan transaksimu' : 'All your transactions',
    searchPlaceholder: isId ? 'Cari transaksi...' : 'Search transactions',
    all: isId ? 'Semua' : 'All',
    moneyIn: isId ? 'Uang masuk' : 'Money in',
    moneyOut: isId ? 'Uang keluar' : 'Money out',

    // Goals
    goalsTitle: isId ? 'Target' : 'Goals',
    goalsSub: isId ? 'Menabung untuk hal yang penting' : 'Save for what matters',
    totalSaved: isId ? 'Total terkumpul' : 'Total saved',
    activeGoals: isId ? 'Target aktif' : 'Active goals',
    addMoney: isId ? 'Tambah tabungan' : 'Add money',

    // Insights
    insightsTitle: isId ? 'Analisis' : 'Insights',
    insightsSub: isId ? 'Ke mana saja uangmu pergi' : 'Where your money went',
    week: isId ? 'Minggu' : 'Week',
    month: isId ? 'Bulan' : 'Month',
    year: isId ? 'Tahun' : 'Year',
    chartView: isId ? 'Grafik' : 'Chart view',
    listView: isId ? 'Daftar' : 'List view',

    // Profile
    profileTitle: isId ? 'Profil' : 'Profile',
    account: isId ? 'AKUN' : 'ACCOUNT',
    preferences: isId ? 'PREFERENSI' : 'PREFERENCES',
    personalInfo: isId ? 'Informasi pribadi' : 'Personal information',
    security: isId ? 'Keamanan' : 'Security',
    notifications: isId ? 'Notifikasi' : 'Notifications',
    language: isId ? 'Bahasa' : 'Language',
    currency: isId ? 'Mata uang' : 'Currency',
    logOut: isId ? 'Keluar akun' : 'Log out',
  };
}
