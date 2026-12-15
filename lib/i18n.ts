export type Lang = "ar" | "en";
const d = {
  ar: { search: "ابحث عن مادة أو ملف…", files: "ملف", subjects: "مادة", chooseYear: "اختر السنة الدراسية", empty: "لا يوجد شيء هنا بعد.", home: "الرئيسية", privacy: "Special Thanks to Body Khalil , Fa5r Almkseky , Saif Mohamed (JR) , Dimiana Bols , Shady Dama ❤️", none: "لا توجد نتائج", notfound: "الصفحة غير موجودة" },
  en: { search: "Search subjects or files…", files: "files", subjects: "subjects", chooseYear: "Choose Academic Year", empty: "Nothing here yet.", home: "Home", privacy: "Special Thanks to Body Khalil , Fa5r Almkseky , Saif Mohamed (JR)  , Dimiana Bols , Shady Dama❤️", none: "No results", notfound: "Page not found" },
};
export const t = (l: Lang) => d[l];
