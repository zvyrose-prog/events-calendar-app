import { db, auth } from './firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  getDoc,
  getDocs 
} from 'firebase/firestore';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  deleteUser,
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  saveEncryptionKey, 
  clearEncryptionKey, 
  encryptObjectData, 
  decryptObjectData 
} from './cryptoUtils';

// --- 1. ניהול משתמשים (הרשמה, כניסה, יציאה) ---

// הרשמה או כניסה שעדיין מתבצעת. היומן נפתח רק אחרי שהיא מסתיימת (ראו subscribeToAuth)
let pendingAuthAction = null;
const runAuthAction = (action) => {
  const promise = action();
  pendingAuthAction = promise;
  const clear = () => { if (pendingAuthAction === promise) pendingAuthAction = null; };
  promise.then(clear, clear);
  return promise;
};

const createNotApprovedError = () =>
  Object.assign(new Error("Email not approved"), { code: "app/email-not-approved" });

// הרשמת לקוח חדש (מייל, טלפון וסיסמה). הכללים של Firestore מאשרים רק מייל שהבעלים הוסיף
export const registerCustomer = (email, phone, password) => runAuthAction(async () => {
  const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const user = userCredential.user;

  // יצירת ושמירת מפתח ההצפנה מקומית במכשיר של הלקוח
  saveEncryptionKey(user.uid, password);

  try {
    await setDoc(doc(db, "users", user.uid), {
      email: email.trim(),
      phone: phone.trim(),
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    // בלי כרטיס לקוח אין יומן: מבטלים את החשבון שנוצר הרגע, כדי שאפשר יהיה להירשם שוב אחרי אישור
    clearEncryptionKey(user.uid);
    try {
      await deleteUser(user);
    } catch (deleteError) {
      console.error("שגיאה בביטול החשבון שלא אושר:", deleteError);
      await signOut(auth);
    }
    throw error.code === "permission-denied" ? createNotApprovedError() : error;
  }

  return user;
});

// האם Firestore דוחה את החשבון כי המייל לא אושר (ולא כי הלקוח חסום או בגלל תקלת רשת)
const isRejectedAsNotApproved = async (uid) => {
  try {
    await getDoc(doc(db, "users", uid));
    return false;
  } catch (error) {
    if (error.code !== "permission-denied") return false;
  }
  try {
    const blockSnap = await getDoc(doc(db, "blockedCustomers", uid));
    return !blockSnap.exists(); // לקוח חסום ממשיך, ויראה את הודעת החסימה
  } catch {
    return false;
  }
};

// התחברות לקוח קיים
export const loginCustomer = (email, password) => runAuthAction(async () => {
  const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
  const user = userCredential.user;

  if (await isRejectedAsNotApproved(user.uid)) {
    await signOut(auth);
    throw createNotApprovedError();
  }

  // גזירת ושמירת מפתח ההצפנה מקומית במכשיר בעת ההתחברות
  saveEncryptionKey(user.uid, password);

  return user;
});

// התנתקות מהמערכת
export const logoutCustomer = async () => {
  if (auth.currentUser) {
    clearEncryptionKey(auth.currentUser.uid);
  }
  await signOut(auth);
};

// האזנה למצב החיבור של הלקוח (מחובר / מנותק)
export const subscribeToAuth = (callback) => {
  return onAuthStateChanged(auth, (user) => {
    // השהיה זעירה שמבטיחה שמפתח ההצפנה נשמר ב-localStorage לפני ש-App.jsx מושך נתונים
    setTimeout(async () => {
      try {
        await pendingAuthAction;
      } catch {
        // השגיאה מוצגת ללקוח במסך הכניסה
      }
      if (auth.currentUser?.uid !== user?.uid) return; // המצב השתנה בינתיים, ויגיע עדכון נפרד
      callback(user);
    }, 50);
  });
};

// --- אזור בעלים ---

// מזהה חשבון הבעלים. חייב להיות זהה למזהה שבכללים של Firestore
export const OWNER_UID = 'dw1oVSnp7BbLY4Wpyl8GFqCoNWs2';

// שליפת כרטיסי הלקוחות (מייל, טלפון ותאריך הצטרפות), מהחדש לישן.
// Firestore מאשר את הקריאה הזו רק לחשבון הבעלים
export const fetchCustomers = async () => {
  const snapshot = await getDocs(collection(db, "users"));
  return snapshot.docs
    .map(docSnap => ({ ...docSnap.data(), id: docSnap.id }))
    .filter(customer => customer.id !== OWNER_UID)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
};

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// מיילים שהבעלים אישר לפתיחת יומן. רק הבעלים יכול לקרוא ולשנות את הרשימה
export const fetchAllowedEmails = async () => {
  const snapshot = await getDocs(collection(db, "allowedEmails"));
  return snapshot.docs.map(docSnap => docSnap.id);
};

export const addAllowedEmail = async (email) => {
  await setDoc(doc(db, "allowedEmails", normalizeEmail(email)), { addedAt: new Date().toISOString() });
};

export const removeAllowedEmail = async (email) => {
  await deleteDoc(doc(db, "allowedEmails", normalizeEmail(email)));
};

// לקוח חסום = יש לו מסמך ב-blockedCustomers. רק הבעלים יכול ליצור או למחוק אותו (לפי הכללים של Firestore)
export const fetchBlockedIds = async () => {
  const snapshot = await getDocs(collection(db, "blockedCustomers"));
  return snapshot.docs.map(docSnap => docSnap.id);
};

// חסימה או שחרור של לקוח. הנתונים שלו לא נמחקים
export const setCustomerBlocked = async (uid, shouldBlock) => {
  const blockRef = doc(db, "blockedCustomers", uid);
  if (shouldBlock) {
    await setDoc(blockRef, { blockedAt: new Date().toISOString() });
  } else {
    await deleteDoc(blockRef);
  }
};

// האזנה בזמן אמת: האם הלקוח המחובר חסום
export const subscribeToBlockStatus = (uid, callback) => {
  return onSnapshot(
    doc(db, "blockedCustomers", uid),
    (docSnap) => callback(docSnap.exists()),
    (error) => {
      console.error("שגיאה בבדיקת מצב החשבון:", error);
      callback(false); // החסימה עצמה נאכפת בכללים, לכן תקלה כאן לא נועלת לקוח תקין
    }
  );
};

// שמירת מועד השימוש האחרון בכרטיס הלקוח, פעם אחת ביום לכל היותר.
// כישלון כאן לא מפריע לעבודה ביומן
export const recordLastSeen = async (user) => {
  if (!user || user.uid === OWNER_UID) return;
  const storageKey = `calendar_last_seen_${user.uid}`;
  const today = new Date().toDateString();
  if (localStorage.getItem(storageKey) === today) return;

  localStorage.setItem(storageKey, today);
  try {
    await setDoc(doc(db, "users", user.uid), {
      email: user.email,
      lastSeenAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    localStorage.removeItem(storageKey); // ננסה שוב בפעם הבאה
    console.error("שגיאה בשמירת מועד השימוש האחרון:", error);
  }
};

// --- 2. ניהול אמנים (פרטי ומוצפן לכל לקוח!) ---

// האזנה לשינויים באמנים של הלקוח בזמן אמת + פענוח אוטומטי
export const subscribeToArtists = (uid, callback) => {
  if (!uid) return () => {};
  const userArtistsRef = collection(db, "users", uid, "artists");
  return onSnapshot(userArtistsRef, (snapshot) => {
    const artistsData = snapshot.docs
      .map(docSnap => decryptObjectData(uid, docSnap.id, docSnap.data()))
      .filter(item => !item._decryptionFailed)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); // מיון מהישן לחדש (החדש נכנס למטה)
      
    callback(artistsData);
  });
};

// הוספת אומן חדש (מוצפן) לתיקיית הלקוח
export const addArtistToFirestore = async (uid, artistData) => {
  const userArtistsRef = collection(db, "users", uid, "artists");
  
  // מוודא שתמיד תהיה חותמת זמן ליצירה לטובת המיון
  const dataWithTimestamp = {
    ...artistData,
    createdAt: artistData.createdAt || Date.now()
  };

  const encryptedData = encryptObjectData(uid, dataWithTimestamp);
  return await addDoc(userArtistsRef, encryptedData);
};

// עדכון אומן קיים (מוצפן) של הלקוח - נשאר בדיוק כמו אצלך
export const updateArtistInFirestore = async (uid, artistId, artistData) => {
  const artistRef = doc(db, "users", uid, "artists", String(artistId));
  
  const dataToUpdate = { ...artistData };
  delete dataToUpdate.id;

  const encryptedData = encryptObjectData(uid, dataToUpdate);
  return await updateDoc(artistRef, encryptedData);
};

// מחיקת אמן מהענן של הלקוח
export const deleteArtistFromFirestore = async (uid, artistId) => {
  const artistRef = doc(db, "users", uid, "artists", String(artistId));
  return await deleteDoc(artistRef);
};

// --- 3. ניהול אירועים (פרטי ומוצפן לכל לקוח!) ---

// האזנה לשינויים באירועים של הלקוח בזמן אמת + פענוח אוטומטי
export const subscribeToEvents = (uid, callback) => {
  if (!uid) return () => {};
  const userEventsRef = collection(db, "users", uid, "events");
  return onSnapshot(userEventsRef, (snapshot) => {
    const eventsData = snapshot.docs
      .map(docSnap => decryptObjectData(uid, docSnap.id, docSnap.data()))
      .filter(item => !item._decryptionFailed);
    callback(eventsData);
  });
};

// הוספת אירוע חדש (מוצפן) לענן של הלקוח
export const addEventToFirestore = async (uid, eventData) => {
  const userEventsRef = collection(db, "users", uid, "events");
  const encryptedData = encryptObjectData(uid, eventData);
  return await addDoc(userEventsRef, encryptedData);
};

// עדכון אירוע קיים (מוצפן) של הלקוח
export const updateEventInFirestore = async (uid, eventId, updatedData) => {
  const eventRef = doc(db, "users", uid, "events", String(eventId));
  
  const dataToUpdate = { ...updatedData };
  delete dataToUpdate.id;

  const encryptedData = encryptObjectData(uid, dataToUpdate);
  return await updateDoc(eventRef, encryptedData);
};

// מחיקת אירוע מהענן של הלקוח
export const deleteEventFromFirestore = async (uid, eventId) => {
  const eventRef = doc(db, "users", uid, "events", String(eventId));
  return await deleteDoc(eventRef);
};

// האזנה ישירה ונקייה להגדרות הטופס האישיות של המשתמש (עורכי וידאו + שדות מותאמים אישית + וואטסאפ)
export const subscribeToUserSettings = (uid, callback) => {
  if (!uid) return () => {};
  const settingsRef = doc(db, "users", uid, "settings", "formConfig");
  
  return onSnapshot(settingsRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      callback({
        editorsList: data.editorsList || [],
        customFields: data.customFields || [],
        whatsappTemplate: data.whatsappTemplate || ''
      });
    } else {
      callback({ editorsList: [], customFields: [], whatsappTemplate: '' });
    }
  });
};

// שמירת הגדרות אישיות (מוצפנות) בענן של הלקוח
export const saveUserSettingsToFirestore = async (uid, settingsData) => {
  const prefRef = doc(db, "users", uid, "settings", "preferences");
  const encryptedData = encryptObjectData(uid, settingsData);
  return await setDoc(prefRef, encryptedData, { merge: true });
};

// שמירה ישירה, ממוזגת ומנקה של הגדרות המשתמש בענן
// שמירה ישירה, ממוזגת ומנקה של הגדרות המשתמש בענן (כולל תפיסת שגיאות)
export const saveUserSettings = async (uid, newSettings) => {
  if (!uid) throw new Error("User ID is required to save settings");
  const settingsRef = doc(db, "users", uid, "settings", "formConfig");
  
  const cleanSettings = JSON.parse(JSON.stringify(newSettings));
  console.log("🚀 Saving clean data to Firebase for UID:", uid, cleanSettings);

  try {
    await setDoc(settingsRef, cleanSettings, { merge: true });
    console.log("✅ Successfully saved to Firebase!");
  } catch (error) {
    console.error("❌ Error saving to Firebase:", error);
    throw error;
  }
};