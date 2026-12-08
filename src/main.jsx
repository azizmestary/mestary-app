import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// A direct link like https://yoursite.com/book opens straight into the customer-facing
// booking portal (no staff login screen). Share this link with customers, or point
// PWABuilder / "Add to Home Screen" at it to give them their own installable app icon.
const path = window.location.pathname.replace(/\/+$/, "");
const isBookingLink = path === "/book";
const isWelcomeLink = path === "/welcome";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App forceBookingMode={isBookingLink} forceWelcomeMode={isWelcomeLink} />
  </React.StrictMode>
);
