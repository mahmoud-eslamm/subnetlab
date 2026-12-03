/*
 * app.js - wires the page to the maths in subnet.js.
 * Reads the input, renders the facts, the binary view and the subnet split.
 */
(function () {
  'use strict';

  var input = document.getElementById('cidr');
  var errorBox = document.getElementById('error');
  var results = document.getElementById('results');
  var splitSelect = document.getElementById('split-prefix');
  var splitBody = document.querySelector('#split-table tbody');
  var splitNote = document.getElementById('split-note');
  var notesList = document.getElementById('notes');

  // element id -> property on the object computeSubnet returns
  var FIELDS = [
    ['cidr-out', 'cidr'],
    ['mask', 'mask'],
    ['wildcard', 'wildcard'],
    ['network', 'network'],
    ['broadcast', 'broadcast'],
    ['usable', 'usableHosts'],
    ['total', 'totalAddresses'],
    ['class', 'ipClass'],
    ['scope', 'scope']
  ];

  var current = null;

  function setText(id, text) {
    var node = document.getElementById(id);
    if (node) node.textContent = text;
  }

  function showError(message) {
    results.hidden = true;
    errorBox.textContent = message;
    errorBox.hidden = false;
    current = null;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  function renderBits(container, binary, prefix) {
    container.textContent = '';
    var octets = binary.split('.');
    octets.forEach(function (octet, octetIndex) {
      var group = document.createElement('span');
      group.className = 'octet';
      for (var bit = 0; bit < octet.length; bit++) {
        var globalBit = octetIndex * 8 + bit;
        var span = document.createElement('span');
        span.className = 'bit ' + (globalBit < prefix ? 'net' : 'host');
        span.textContent = octet[bit];
        group.appendChild(span);
      }
      container.appendChild(group);
      if (octetIndex < 3) {
        var dot = document.createElement('span');
        dot.className = 'dot';
        dot.textContent = '.';
        container.appendChild(dot);
      }
    });
  }

  function renderSplitOptions(detail) {
    var prefix = detail.prefix;
    var choices = [];
    for (var next = prefix + 1; next <= Math.min(prefix + 4, 30); next++) {
      choices.push(next);
    }
    if (choices.indexOf(30) === -1 && prefix < 30) choices.push(30);

    var previous = splitSelect.value;
    splitSelect.textContent = '';
    choices.forEach(function (choice) {
      var option = document.createElement('option');
      option.value = String(choice);
      var count = Math.pow(2, choice - prefix);
      option.textContent = '/' + choice + '  (' + count + (count === 1 ? ' subnet' : ' subnets') + ')';
      splitSelect.appendChild(option);
    });
    if (choices.length) {
      var keep = choices.indexOf(parseInt(previous, 10));
      splitSelect.value = String(keep === -1 ? choices[0] : choices[keep]);
    }
  }

  function renderSplit(detail) {
    var newPrefix = parseInt(splitSelect.value, 10);
    if (!newPrefix || newPrefix <= detail.prefix) {
      splitBody.textContent = '';
      splitNote.textContent = 'Pick a longer prefix than /' + detail.prefix + ' to split this subnet.';
      return;
    }
    var limit = 64;
    var rows = Subnet.splitSubnet(detail.input & Subnet.maskForPrefix(detail.prefix), detail.prefix, newPrefix, limit);
    var total = Math.pow(2, newPrefix - detail.prefix);

    splitBody.textContent = '';
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      [row.cidr, row.firstHost + ' - ' + row.lastHost, row.broadcast, String(row.usableHosts)]
        .forEach(function (cell) {
          var td = document.createElement('td');
          td.textContent = cell;
          tr.appendChild(td);
        });
      splitBody.appendChild(tr);
    });

    splitNote.textContent = total > limit
      ? 'Showing the first ' + limit + ' of ' + total + ' subnets.'
      : total + (total === 1 ? ' subnet' : ' subnets') + ' of /' + newPrefix + '.';
  }

  function renderNotes(detail) {
    notesList.textContent = '';
    if (!detail.notes.length) {
      notesList.hidden = true;
      return;
    }
    detail.notes.forEach(function (note) {
      var li = document.createElement('li');
      li.textContent = note;
      notesList.appendChild(li);
    });
    notesList.hidden = false;
  }

  function render() {
    var text = input.value;
    if (!text.trim()) {
      showError('Type an address to start, for example 192.168.10.130/26.');
      return;
    }

    var parsed = Subnet.parseCidr(text);
    if (!parsed) {
      showError('That is not an IPv4 address or CIDR block I can read. Try 192.168.10.130/26, 10.0.0.5/8 or 172.16.5.130/255.255.240.0.');
      return;
    }

    var detail = Subnet.computeSubnet(parsed.ip, parsed.prefix);
    current = detail;

    clearError();
    results.hidden = false;

    FIELDS.forEach(function (pair) {
      setText(pair[0], String(detail[pair[1]]));
    });
    setText('hosts', detail.firstHost + ' - ' + detail.lastHost);

    renderBits(document.getElementById('bits-ip'), detail.binaryIp, detail.prefix);
    renderBits(document.getElementById('bits-mask'), detail.binaryMask, detail.prefix);
    renderNotes(detail);
    renderSplitOptions(detail);
    renderSplit(detail);
  }

  function copyText(text, button) {
    function done() {
      var original = button.textContent;
      button.textContent = 'copied';
      button.classList.add('done');
      setTimeout(function () {
        button.textContent = original;
        button.classList.remove('done');
      }, 1200);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {});
      return;
    }
    var area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (error) { /* clipboard unavailable */ }
    document.body.removeChild(area);
  }

  document.addEventListener('click', function (event) {
    var example = event.target.closest('#examples button');
    if (example) {
      input.value = example.getAttribute('data-cidr');
      render();
      input.focus();
      return;
    }

    var copyButton = event.target.closest('button.copy');
    if (copyButton && current) {
      var target = document.getElementById(copyButton.getAttribute('data-copy'));
      if (target) copyText(target.textContent, copyButton);
    }
  });

  input.addEventListener('input', render);
  splitSelect.addEventListener('change', function () {
    if (current) renderSplit(current);
  });

  render();
})();
