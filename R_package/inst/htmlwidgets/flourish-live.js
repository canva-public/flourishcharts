window.onerror = function (error, url, line) {
  // add to the body tag a big red error message if one comes back from flourish js library
  // this may be the only feedback that something is wrong with data format
  var new_elem = document.createElement('div');
  new_elem.style.color = "red";
  new_elem.innerText = 'ERR:' + error + ' URL:' + url + ' L:' + line
  document.body.insertAdjacentElement("afterbegin", new_elem);
};

function findEmbedIframe(container, fallbackId) {
  if (container && container.id) {
    var chartId = container.id.replace(/^htmlwidget-/, 'chart-');
    var frame = document.getElementById(chartId);
    if (frame) {
      return frame;
    }
  }
  if (container && container.previousElementSibling && container.previousElementSibling.tagName === 'IFRAME') {
    return container.previousElementSibling;
  }
  return fallbackId ? document.getElementById(fallbackId) : null;
}

function isAcceptedFlourishOrigin(origin) {
  if (origin === document.location.origin) {
    return true;
  }
  return /\/\/localhost:\d+$|\/\/(?:public|app)\.flourish\.devlocal$|\/\/flourish-api\.com$|\.flourish\.(?:local(:\d+)?|net|rocks|studio)$|\.uri\.sh$|\/\/flourish-user-templates\.com$/.test(origin);
}

function isString(value) {
  return typeof value === 'string' || value instanceof String;
}

function isPossibleHeight(n) {
  if (typeof n === 'number') {
    return !isNaN(n) && isFinite(n) && n >= 0;
  }
  if (isString(n)) {
    return /\d/.test(n) && /^[0-9]*(\.[0-9]*)?(cm|mm|Q|in|pc|pt|px|em|ex|ch|rem|lh|vw|vh|vmin|vmax|%)?$/i.test(n);
  }
  return false;
}

function isValidResizeMessage(message) {
  return isString(message.src) && isString(message.context) && isPossibleHeight(message.height);
}

HTMLWidgets.widget({
  name: 'flourish-live',
  type: 'output',
  factory: function (el, width, height) {
    return {
      renderValue: function (x) {
        function replaceNullWithNaN(obj) {
          for (let key in obj) {
            if (obj.hasOwnProperty(key) && obj[key] === null) {
              obj[key] = NaN;
            }
          }
        }
        function convert_to_wide(test) {
          for (var i in test) {
            if (typeof test[i] === 'object') {
              // convert array of arrays to array of objects
              test[i] = HTMLWidgets.dataframeToD3(test[i])
              test[i].forEach(obj => replaceNullWithNaN(obj));
            }
          }
        }
        function isEmpty(value) {
          return (
            value === null || 
            value === undefined || 
            value === '' || 
            (Array.isArray(value) && value.length === 0) || 
            (typeof value === 'object' && Object.keys(value).length === 0)
          );
        }
        function removeEmpty(obj) {
          for (let key in obj) {
            if (isEmpty(obj[key])) {
              delete obj[key];
            }
          }
          return obj;
        }
        convert_to_wide(x.data);
        convert_to_wide(x.base_data);
        for (let key in x.bindings) {
          if (x.bindings.hasOwnProperty(key)) {
            let obj = x.bindings[key];
            for (let prop in obj) {
              if (obj.hasOwnProperty(prop) && obj[prop] === "list") {
                obj[prop] = [];
              }
            }
          }
        };
        let opts = {
          template: x.template, // Template ID
          version: x.version, // Template version
          container: x.elementId, // Selector for target DOM element
          chart_id: x.chart_id, // chart ID
          api_key: x.api_key, // Go to account settings or contact support@flourish.studio to get an API key
          bindings: x.bindings,
          data: x.data,
          state: x.state,
          base_visualisation_data_format: "object"
        }
        if (x.base_visualisation_id) {
          // base_visualisation_data_format can now be an array of arrays or array of objects as v5.0.2 of the API.
          opts.base_visualisation_id = String(x.base_visualisation_id)
          opts.bindings = x.bindings || x.base_bindings
          opts.data = x.data || x.base_data
          opts.metadata = x.metadata || x.base_metadata
          // merge the two states together. If there is a replacement value for a key in x.base_state, replace with the value in x.state (set in the R/Python code)
          opts.state = { ...x.base_state, ...x.state }
        }
        // Patch flourish code to use a pre-existing element to avoid RStudio security "feature"
        // https://github.com/rstudio/rstudio/blob/b9279fae0015a31932a3e59823961b2302be627e/src/node/desktop/src/main/main-window.ts#L123
        // https://github.com/rstudio/rstudio/issues/12494
        // https://github.com/rstudio/rstudio/issues/12620
        // https://github.com/rstudio/rstudio/pull/12706
        window.embedding = {
          createEmbedIframe: (embedUrl, container) => {
            return findEmbedIframe(container, x.chart_id);
          },
          startEventListeners: (callback, allowedMethods) => {
            if (window._flourishResizeListenerAttached) {
              return;
            }
            window._flourishResizeListenerAttached = true;
            window.addEventListener('message', function (event) {
              if (event.source == null || !isAcceptedFlourishOrigin(event.origin)) {
                return;
              }
              var message;
              try {
                message = typeof event.data === 'object' ? event.data : JSON.parse(event.data);
              } catch (e) {
                return;
              }
              if (!message || message.sender !== 'Flourish' || !message.method) {
                return;
              }
              if (Array.isArray(allowedMethods) && !allowedMethods.includes(message.method)) {
                return;
              }
              if (message.method === 'resize' && !isValidResizeMessage(message)) {
                return;
              }
              var frames = document.querySelectorAll('iframe');
              for (var i = 0; i < frames.length; i++) {
                if (frames[i].contentWindow === event.source || frames[i].contentWindow === event.source.parent) {
                  if (message.method === 'resize' && frames[i].getAttribute('data-auto-height') !== 'true') {
                    return;
                  }
                  callback(message, frames[i]);
                  return;
                }
              }
            });
          }
        };
        // set the default html widget container height to 0, preserving knitr chunk height on the iframe when not auto-sizing.
        var container_div_id = opts.container.substring(1);
        var container_div = document.getElementById(container_div_id);
        var iframe_el = document.getElementById(x.chart_id);
        var is_htmlwidgets_fallback =
          container_div.style.width === '960px' &&
          container_div.style.height === '500px';
        if (
          iframe_el &&
          !x.auto_height &&
          !x.fixed_height &&
          !is_htmlwidgets_fallback &&
          iframe_el.getAttribute('height') !== '100%' &&
          container_div.style.height &&
          container_div.style.height !== '0px'
        ) {
          iframe_el.style.height = container_div.style.height;
        }
        container_div.style.height = "0px";
        flourish_visualisation = new Fleet(opts);
        if (x.base_visualisation_id && !flourish_visualisation.template_loaded){
          flourish_visualisation.template_loaded = true
        }
        if (x.state.snapshot) {
          var snapshot_options = x.state.snapshot;
          flourish_visualisation.snapshot(snapshot_options, function (error, data) {
            if (error) {
                console.error(error);
                return;
            }
            console.log(data.data); // "data:image/jpeg;base64,..."
          });
        }
      },
      resize: function (width, height) {
        // TODO: code to re-render the widget with a new size
      }
    };
  }
});
