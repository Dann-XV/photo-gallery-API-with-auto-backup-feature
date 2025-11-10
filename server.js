const express = require('express');
const multer = require('multer');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const app = express();
require('dotenv').config();
const port = process.env.PORT;

// middlewares
app.use(express.json());
app.use('/public', express.static('public'));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/backups", express.static(path.join(__dirname, "backups")));

["uploads", "backups"].forEach((folder) => {
  if (!fs.existsSync(`./${folder}`)) {
    fs.mkdirSync(`./${folder}`);
  }
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    // Add timestamp to avoid name conflicts
    const uniqueName = file.originalname;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

// Routes
app.post("/upload", upload.single("photo"), (req, res) => {
  if (!req.file) {
    return res.status(400).send("No file uploaded.");
  }

  const { filename, path: filePath } = req.file;


  const backupPath = path.join(__dirname, "backups", filename);
  fs.copyFile(filePath, backupPath, (err) => {
    if (err) {
      console.error("Backup failed:", err);
      return res.status(500).send("File uploaded but backup failed.");
    }

    console.log(`Backup created for ${filename}`);


    const fileData = {
      filename,
      uploadTime: new Date().toISOString(),
      originalPath: filePath,
      backupPath,
    };

    let data = [];
    if (fs.existsSync("data.json")) {
      data = JSON.parse(fs.readFileSync("data.json", "utf8"));
    }
    data.push(fileData);
    fs.writeFileSync("data.json", JSON.stringify(data, null, 2));


    res.send(`
      <h3>File uploaded and backed up successfully!</h3>
      <p>File: ${filename}</p>
      <a href="/gallery">View Gallery</a>
    `);
  });
});

app.get("/api/images", (req, res) => {
  const uploadDir = path.join(__dirname, "uploads");

  fs.readdir(uploadDir, (err, files) => {
    if (err) {
      console.error("Error reading uploads folder:", err);
      return res.status(500).json({ error: "Unable to load images." });
    }

    const imageFiles = files.filter((file) =>
      /\.(jpg|jpeg|png|gif|webp)$/i.test(file)
    );

   
    const imageUrls = imageFiles.map(
      (filename) => `/uploads/${filename}`
    );

    res.json(imageUrls);
  });
});

// deleting logic
app.delete("/delete/:filename", (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(__dirname, "uploads", filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ message: "File not found in uploads." });
  }

  fs.unlink(filePath, (err) => {
    if (err) {
      console.error("Error deleting file:", err);
      return res.status(500).json({ message: "Failed to delete file." });
    }
    console.log(`Deleted file: ${filename}`);
    res.json({ message: "File deleted successfully." });
  });
});

// RESTORE LOGIC
app.post("/restore/:filename", (req, res) => {
  const filename = req.params.filename;
  const backupPath = path.join(__dirname, "backups", filename);
  const uploadPath = path.join(__dirname, "uploads", filename);

  if (!fs.existsSync(backupPath)) {
    return res.status(404).json({ message: "Backup not found for this file." });
  }

  // Copy from backups to uploads
  fs.copyFile(backupPath, uploadPath, (err) => {
    if (err) {
      console.error("Error restoring file:", err);
      return res.status(500).json({ message: "Failed to restore file." });
    }
    console.log(`Restored file: ${filename}`);
    res.json({ message: "File restored successfully." });
  });
});


app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});