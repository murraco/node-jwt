const { STATUS_CODES } = require('http');
const express = require('express');
const bodyParser = require('body-parser');

const routes = require('./routes/index');
const errorHandler = require('./middleware/errorHandler');

const httpError = (status) => Object.assign(new Error(STATUS_CODES[status]), { status });

const app = express();

// Express decodes a path only for routes with a parameter, so any other path with an
// invalid percent escape (such as /%E0%A4%A) would reach the routes and answer 404.
app.use((req, res, next) => {
  try {
    decodeURIComponent(req.path);
  } catch {
    return next(httpError(400));
  }

  return next();
});

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// body-parser 2 leaves req.body undefined when a request has no body, and express-validation
// skips a falsy body, so the controllers get an empty object instead.
app.use((req, res, next) => {
  if (req.body === undefined) {
    req.body = {};
  }
  next();
});

app.use('/', routes);

app.use((req, res, next) => next(httpError(404)));

app.use(errorHandler);

module.exports = app;
