/** Build the HTML snippet for an injected data block from org tables. */
export const buildDataBlockHtml = (type, data, campaign) => {
  let html = '';

  switch (type) {
    case 'mission':
      html = `<blockquote><strong>Our Mission</strong><br>${data}</blockquote>`;
      break;
    case 'goal':
      html = `<p>🎯 <strong>${data.title || data.goal_text}</strong> — ${data.description || data.goal_text}</p>`;
      break;
    case 'program':
      html = `<h3>📋 ${data.name}</h3><p>${data.description || 'Program details coming soon.'}</p>`;
      break;
    case 'team':
      html = `<p>👤 <strong>${data.profiles?.full_name || 'Team Member'}</strong> — ${data.job_title || data.role || 'Staff'}</p>`;
      break;
    case 'event':
      html = `<h3>📅 ${data.title || data.name}</h3><p>${data.description || ''}</p><p><em>${data.event_date ? new Date(data.event_date).toLocaleDateString() : ''}</em></p>`;
      break;
    case 'output':
      html = `<p>📊 Served <strong>${data.quantity}</strong> ${(data.output_type || '').replace(/_/g, ' ')} (${data.period_start} — ${data.period_end})</p>`;
      break;
    case 'donation_summary': {
      const total = data.reduce((sum, d) => sum + (d.amount || 0), 0);
      const count = data.length;
      html = `<table><tr><th>Metric</th><th>Value</th></tr><tr><td>Total Donations</td><td>$${total.toLocaleString()}</td></tr><tr><td>Number of Donors</td><td>${count}</td></tr><tr><td>Average Gift</td><td>$${count > 0 ? Math.round(total / count).toLocaleString() : '0'}</td></tr></table>`;
      break;
    }
    case 'campaign_progress': {
      const goal = campaign?.goal || 0;
      const raised = campaign?.raised || 0;
      const pct = goal > 0 ? Math.round((raised / goal) * 100) : 0;
      html = `<h3>Campaign Progress</h3><p><strong>$${raised.toLocaleString()}</strong> raised of <strong>$${goal.toLocaleString()}</strong> goal (<strong>${pct}%</strong>)</p>`;
      break;
    }
    default:
      html = `<p>${JSON.stringify(data)}</p>`;
  }

  return html;
};
