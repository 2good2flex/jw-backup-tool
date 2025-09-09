# JW Library Backup Merger

> **Private project – not affiliated with jw.org or Jehovah’s Witnesses.**  
> This tool is shared “as is” because I needed it myself and thought it could be useful to others.

---

## 📖 About

**JW Library Backup Merger** is a client-side web tool to **combine multiple JW Library backups** into a single consistent one.  
It runs entirely in your browser – **100% offline**, no data is ever uploaded.

The official JW Library app allows exporting backups, but it does not provide a way to unify them across devices.  
This project tries to fill that gap.

---

## ✨ Features

- Merge multiple `.jwlibrary`, `.zip` or `.db` backups  
- Runs fully in the browser (JavaScript + WebAssembly)  
- Avoids duplicates by using **primary keys / GUIDs**  
- Resolves conflicts based on **latest modification timestamp**  
- Re-packs result as a valid `.jwlibrary` file that can be re-imported  
- Works offline as a static page (`index.html + script.js`)

---

## 🛠️ Usage

1. Open the Merger Tool in your browser.  
2. Drag & drop your exported backups (`.jwlibrary` / `.zip` / `.db`).  
3. Click **Merge & Download**.  
4. Import the generated backup into JW Library on your device.  

⚠️ **Important:**  
- Always test the result on a spare device or a copy of your data first.  
- The JW Library schema can change between versions; merging is **best effort**.  


## 🤝 Contributing

Feel free to fork and improve! Pull requests are welcome, especially for:

- Better handling of edge cases in the database schema  
- UI/UX improvements  
- Documentation in other languages  

---

## 📬 Contact

If you have questions, suggestions or bug reports, please:

- Open an Issue
- Or use the contact form on [jw-backup.org](https://jw-backup.org)  

---

## ⚖️ Disclaimer

This is an **independent private project**.  
It is **not** officially connected with jw.org or Jehovah’s Witnesses.  
Use at your own risk. The author assumes no responsibility for data loss.  

---
