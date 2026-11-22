const express = require("express");
const proxy = require("express-http-proxy");
const morgan = require("morgan");
const dotenv = require("dotenv");
const cors = require("cors");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// middleware
app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// allow cross-origin requests from front-end
app.use(cors({ origin: "http://localhost:5173", credentials: true }));

// health check
app.get("/", (req, res) => {
  res.send("API Gateway is running");
});

// Proxy requests to services
app.use("/users", proxy("http://localhost:4000"));
app.use("/mentors", proxy("http://localhost:8000"));

// start server
app.listen(PORT, () => {
  console.log(`API Gateway is running on port ${PORT}`);
});