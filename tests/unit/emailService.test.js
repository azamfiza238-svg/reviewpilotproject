jest.mock('nodemailer');

describe('Email Service — Google Business Profile Notifications', () => {
  let sendGoogleBusinessConnectedEmail;
  let sendGoogleBusinessDisconnectedEmail;
  let mockSendMail;

  beforeEach(() => {
    jest.resetModules();
    process.env.NODE_ENV = 'test';
    process.env.SMTP_HOST = 'smtp.test.local';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'noreply@test.local';
    process.env.SMTP_PASS = 'test-pass';
    process.env.CLIENT_URL = 'http://localhost:3000';

    const nodemailer = require('nodemailer');
    mockSendMail = jest.fn().mockResolvedValue({ messageId: 'msg-123' });
    nodemailer.createTransport.mockReturnValue({ sendMail: mockSendMail });

    ({
      sendGoogleBusinessConnectedEmail,
      sendGoogleBusinessDisconnectedEmail
    } = require('../../services/emailService'));
  });

  test('sendGoogleBusinessConnectedEmail sends confirmation email to owner', async () => {
    const res = await sendGoogleBusinessConnectedEmail({
      to: 'owner@example.com',
      name: 'Ali <Owner>'
    });

    expect(res.sent).toBe(true);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const mailArgs = mockSendMail.mock.calls[0][0];
    expect(mailArgs.to).toBe('owner@example.com');
    expect(mailArgs.subject).toMatch(/connected/i);
    expect(mailArgs.html).toContain('Ali &lt;Owner&gt;');
  });

  test('sendGoogleBusinessDisconnectedEmail sends disconnection notice with business name', async () => {
    const res = await sendGoogleBusinessDisconnectedEmail({
      to: 'owner@example.com',
      name: 'Sara',
      businessName: 'Cafe Pilot'
    });

    expect(res.sent).toBe(true);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const mailArgs = mockSendMail.mock.calls[0][0];
    expect(mailArgs.to).toBe('owner@example.com');
    expect(mailArgs.subject).toMatch(/disconnected/i);
    expect(mailArgs.text).toContain('Cafe Pilot');
    expect(mailArgs.html).toContain('Cafe Pilot');
  });
});
