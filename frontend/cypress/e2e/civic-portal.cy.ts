describe('Civic Complaint Portal E2E', () => {
  it('logs in as citizen and files a complaint', () => {
    cy.intercept('POST', '**/api/auth/refresh', { statusCode: 401 });
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: {
        accessToken: 'citizen-access-token',
        user: {
          id: 'u-citizen',
          name: 'Alice Citizen',
          email: 'citizen@example.com',
          role: 'citizen',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    }).as('loginCitizen');

    cy.intercept('GET', '**/api/notifications*', {
      statusCode: 200,
      body: { notifications: [], unreadCount: 0, pagination: { page: 1, totalPages: 1 } },
    });

    cy.intercept('GET', '**/api/complaints*', {
      statusCode: 200,
      body: { complaints: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    });

    cy.intercept('POST', '**/api/complaints', {
      statusCode: 201,
      body: { complaint: { _id: 'c-1', title: 'Broken Road' } },
    }).as('createComplaint');

    cy.visit('/login');
    cy.get('input[type="email"]').type('citizen@example.com');
    cy.get('input[type="password"]').type('Password123!');
    cy.get('button[type="submit"]').click();
    cy.wait('@loginCitizen');

    cy.url().should('include', '/my-complaints');
    cy.contains('File Complaint').click();
    cy.url().should('include', '/file-complaint');

    cy.get('#title').type('Broken Road');
    cy.get('#description').type('Large pothole near central square');
    cy.get('#address').type('100 Main St');
    cy.get('button[type="submit"]').click();
    cy.wait('@createComplaint');

    cy.url().should('include', '/my-complaints');
  });

  it('logs in as ward officer and updates complaint status', () => {
    cy.intercept('POST', '**/api/auth/refresh', { statusCode: 401 });
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: {
        accessToken: 'officer-access-token',
        user: {
          id: 'u-officer',
          name: 'Bob Officer',
          email: 'officer@example.com',
          role: 'ward_officer',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    }).as('loginOfficer');

    cy.intercept('GET', '**/api/notifications*', {
      statusCode: 200,
      body: { notifications: [], unreadCount: 0, pagination: { page: 1, totalPages: 1 } },
    });

    cy.intercept('GET', '**/api/complaints*', {
      statusCode: 200,
      body: {
        complaints: [
          {
            _id: 'c-10',
            title: 'Streetlight Out',
            category: 'streetlight',
            priority: 'high',
            status: 'assigned',
            location: { type: 'Point', coordinates: [77.6, 13.0] },
            address: '12 Oak St',
            photos: [],
            timeline: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      },
    });

    cy.intercept('PUT', '**/api/complaints/c-10/status', {
      statusCode: 200,
      body: { complaint: { _id: 'c-10', status: 'resolved' } },
    }).as('updateStatus');

    cy.visit('/login');
    cy.get('input[type="email"]').type('officer@example.com');
    cy.get('input[type="password"]').type('Password123!');
    cy.get('button[type="submit"]').click();
    cy.wait('@loginOfficer');

    cy.url().should('include', '/ward-complaints');
    cy.contains('Streetlight Out').should('be.visible');
    cy.get('tbody select').select('resolved');
    cy.wait('@updateStatus');
  });

  it('logs in as admin and verifies dashboard analytics data', () => {
    cy.intercept('POST', '**/api/auth/refresh', { statusCode: 401 });
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: {
        accessToken: 'admin-access-token',
        user: {
          id: 'u-admin',
          name: 'Carol Admin',
          email: 'admin@example.com',
          role: 'admin',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    }).as('loginAdmin');

    cy.intercept('GET', '**/api/notifications*', {
      statusCode: 200,
      body: { notifications: [], unreadCount: 0, pagination: { page: 1, totalPages: 1 } },
    });

    cy.intercept('GET', '**/api/admin/analytics', {
      statusCode: 200,
      body: {
        totalComplaints: 42,
        escalatedCount: 3,
        avgResolutionTimeHours: 14.5,
        slaBreachRate: 7.14,
        byStatus: [],
        byCategory: [],
        byDate: [],
        byWard: [],
      },
    }).as('getAnalytics');

    cy.visit('/login');
    cy.get('input[type="email"]').type('admin@example.com');
    cy.get('input[type="password"]').type('Password123!');
    cy.get('button[type="submit"]').click();
    cy.wait('@loginAdmin');
    cy.wait('@getAnalytics');

    cy.url().should('include', '/admin');
    cy.contains('42').should('be.visible');
    cy.contains('3').should('be.visible');
  });
});
