// =====================================================================
//  הגדרות האפליקציה — זה הקובץ היחיד שצריך לערוך לפני העלאה לאוויר
// =====================================================================
window.YAGO_CONFIG = {
  // כתובת ה-Web App של Google Apps Script (פריסה → אפליקציית אינטרנט → כתובת שמסתיימת ב-/exec)
  // השארה ריקה = מצב הדגמה מקומי.
  GAS_URL: 'https://script.google.com/macros/s/AKfycbytN7iCQjfWghSNK6W_HAeEza5tLKm0HVbK7oKV1pHgb_TiQ-P8G4RtLKBzbp9zRswj/exec',

  // כתובת האפליקציה לאחר העלאה (לקישורי QR ושיתוף). ריק = הכתובת הנוכחית.
  APP_URL: 'https://yshaigabai.github.io/yago-panels/',

  COMPANY: {
    name: 'יאגו הנדסת חשמל והנדסה אזרחית בע"מ',
    short: 'יאגו',
    hp: '516368982',
    address: 'נתיבות',
    phone: '',
    email: '',
    license_note: 'יצרן לוחות מורשה · עד 2,500A · IEC 61439',
    logo: 'icons/logo.png',
  },

  // תיקיות קבצים לכל פרויקט (קוד לאחסון ← שם תצוגה בעברית)
  FOLDERS: [
    ['01_order', '01_הזמנה'],
    ['02_design', '02_תכנון'],
    ['03_changes', '03_שינויים'],
    ['04_purchase', '04_רכש'],
    ['05_production', '05_ייצור'],
    ['06_tests', '06_בדיקות'],
    ['07_shipping', '07_אריזה_ומשלוח'],
    ['08_photos', '08_תמונות'],
  ],
};
