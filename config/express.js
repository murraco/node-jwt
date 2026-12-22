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

// body-parser 2.x leaves req.body as undefined for a request with no body, instead of
// defaulting it to {} like 1.x did. express-validation only checks req.body against a
// schema when it's truthy, so an undefined body skips validation entirely and reaches
// the controllers, which all assume req.body is an object.
app.use((req, res, next) => {
  if (req.body === undefined) {
    req.body = {};
  }
  next();
});

// Mount all routes on / path
app.use('/', routes);

app.use((req, res, next) => next(httpError(404)));

app.use(errorHandler);

module.exports = app;
