// Navigation setup
function setupNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  
  navItems.forEach(item => {
    const href = item.getAttribute('href');
    if (href && currentPage.includes(href.replace('.html', ''))) {
      item.classList.add('active');
    }
    
    item.addEventListener('click', function(e) {
      if (this.getAttribute('href')) {
        navItems.forEach(i => i.classList.remove('active'));
        this.classList.add('active');
      }
    });
  });
}

// Toggle segment view
function toggleSegment(mode) {
  const buttons = document.querySelectorAll('.toggle-btn');
  buttons.forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  
  // Store preference
  localStorage.setItem('segmentView', mode);
}

// Chart colors
const chartColors = {
  oc: '#2563EB',
  agg: '#D97706',
  tamp: '#7C3AED',
  ecco: '#16A34A',
  coAgg: '#0891B2',
  coEcco: '#0D9488',
  coTamp: '#6366F1',
  coIcco: '#BE185D'
};

// Initialize on page load
document.addEventListener('DOMContentLoaded', setupNavigation);

// Chart utility functions
function createLineChart(ctx, label, data, color = chartColors.oc) {
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [{
        label: label,
        data: data.values,
        borderColor: color,
        backgroundColor: `rgba(${hexToRgb(color).join(', ')}, 0.05)`,
        borderWidth: 2.5,
        tension: 0.4,
        fill: true,
        pointRadius: 5,
        pointBackgroundColor: color,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { color: 'rgba(0, 0, 0, 0.05)' }
        },
        x: {
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { display: false }
        }
      }
    }
  });
}

function createBarChart(ctx, labels, datasets) {
  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { color: '#6B7280', font: { size: 12, weight: '600' }, padding: 16 }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { color: 'rgba(0, 0, 0, 0.05)' }
        },
        x: {
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { display: false }
        }
      }
    }
  });
}

function createDoughnutChart(ctx, labels, data, colors) {
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: data,
        backgroundColor: colors,
        borderColor: '#FFFFFF',
        borderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { color: '#6B7280', font: { size: 12, weight: '600' }, padding: 12 }
        }
      }
    }
  });
}

function createMultiLineChart(ctx, datasets, labels) {
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { color: '#6B7280', font: { size: 12, weight: '600' }, padding: 16 }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { color: 'rgba(0, 0, 0, 0.05)' }
        },
        x: {
          ticks: { color: '#9CA3AF', font: { size: 12, weight: '500' } },
          grid: { display: false }
        }
      }
    }
  });
}

// Helper function to convert hex to RGB
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16)
  ] : [37, 99, 235];
}

// Animate numbers on scroll
function animateNumbers() {
  const statValues = document.querySelectorAll('.stat-value');
  statValues.forEach(element => {
    if (element.textContent.match(/^\d+/)) {
      const finalValue = parseInt(element.textContent);
      let currentValue = 0;
      const increment = Math.ceil(finalValue / 30);
      
      const interval = setInterval(() => {
        currentValue += increment;
        if (currentValue >= finalValue) {
          element.textContent = finalValue;
          clearInterval(interval);
        } else {
          element.textContent = currentValue;
        }
      }, 20);
    }
  });
}

// Initialize animations on page load
document.addEventListener('DOMContentLoaded', animateNumbers);
