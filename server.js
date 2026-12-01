const cds = require('@sap/cds');
const express = require('express');
const path = require('node:path');
cds.on('bootstrap', app => {
    // Serve the built React storefront and CAP API from the same origin.
    app.use(express.static(path.join(__dirname, 'app/hotel/dist')));
});
module.exports = cds.server;
