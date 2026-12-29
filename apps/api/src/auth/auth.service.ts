import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { SessionService } from './session.service';
import { MAIL_QUEUE, MAIL_JOBS } from '../mail/mail.constants';
import { toUserResponse } from './to-user-response';
import type { TenantMembership } from './membership.service';
import type { MeResponse, SignUpRequest, UserResponse } from '@repo/contracts';
import type { User } from '@repo/db';

const MAGIC_LINK_EXPIRY_MINUTES = 15;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
  ) {}

  /**
   * Creates an unconfirmed diner account and emails its first sign-in link.
   * An email that already has an account gets the same answer, so sign-up
   * can't be used to find out who is registered.
   */
  async signUp({
    firstName,
    lastName,
    email,
  }: SignUpRequest): Promise<{ success: boolean }> {
    const name = `${firstName} ${lastName}`;
    // One statement, so two sign-ups at once can't both create the account
    const { count } = await this.prisma.user.createMany({
      data: [{ email, name }],
      skipDuplicates: true,
    });

    if (count === 0) {
      // Nobody has proved they own an unconfirmed address, so the latest
      // sign-up wins. A confirmed account is never changed here.
      await this.prisma.user.updateMany({
        where: { email, isConfirmed: false, suspendedAt: null },
        data: { name },
      });
    }

    return this.requestMagicLink(email);
  }

  /**
   * Request a magic link for the given email
   * Creates a magic link token and queues an email to be sent
   */
  async requestMagicLink(email: string): Promise<{ success: boolean }> {
    // Find user by email
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Don't reveal if user exists - still return success
      this.logger.warn(`Magic link requested for non-existent email: ${email}`);
      return { success: true };
    }

    if (user.suspendedAt) {
      // Same answer as for an unknown email: no link, and nothing revealed
      this.logger.warn(`Magic link requested for suspended user ${user.id}`);
      return { success: true };
    }

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + MAGIC_LINK_EXPIRY_MINUTES * 60 * 1000,
    );

    // Invalidate any existing magic links for this user
    await this.prisma.magicLink.updateMany({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() }, // Mark as used to invalidate
    });

    // Create new magic link
    await this.prisma.magicLink.create({
      data: {
        userId: user.id,
        token,
        expiresAt,
      },
    });

    // Build magic link URL
    const appUrl = process.env.APP_URL;
    const magicLinkUrl = `${appUrl}/auth/verify?token=${token}`;

    // Queue email
    await this.mailQueue.add(MAIL_JOBS.SEND_MAGIC_LINK, {
      email: user.email,
      magicLink: magicLinkUrl,
      // Anyone can type a name and someone else's email at sign-up, so the name
      // stays out of the email until the address is confirmed
      userName: user.isConfirmed ? user.name : undefined,
    });

    this.logger.log(`Magic link queued for user ${user.id}`);
    return { success: true };
  }

  /**
   * Verify a magic link token and create a session
   * Returns the session ID on success
   */
  async verifyMagicLink(token: string): Promise<{
    sessionId: string;
    user: UserResponse;
  }> {
    // Find the magic link
    const magicLink = await this.prisma.magicLink.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!magicLink) {
      throw new NotFoundException('Invalid or expired magic link');
    }

    // Check if already used
    if (magicLink.usedAt) {
      throw new NotFoundException('This magic link has already been used');
    }

    // Check if expired
    if (magicLink.expiresAt < new Date()) {
      throw new NotFoundException('This magic link has expired');
    }

    // A link sent before the suspension
    if (magicLink.user.suspendedAt) {
      throw new ForbiddenException('This account is suspended');
    }

    // Claim the link. The usedAt condition makes this atomic, so two concurrent
    // requests with the same token cannot both create a session.
    const claimed = await this.prisma.magicLink.updateMany({
      where: { id: magicLink.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (claimed.count === 0) {
      throw new NotFoundException('This magic link has already been used');
    }

    // Confirm user email if not already confirmed
    const user = magicLink.user.isConfirmed
      ? magicLink.user
      : await this.prisma.user.update({
          where: { id: magicLink.user.id },
          data: { isConfirmed: true },
        });

    // Create session
    const sessionId = await this.sessionService.createSession(magicLink.userId);

    this.logger.log(`User ${magicLink.userId} authenticated via magic link`);

    return {
      sessionId,
      user: toUserResponse(user),
    };
  }

  /**
   * The signed-in user for /auth/me, with the restaurant they work for (the
   * membership the AuthGuard loaded), so the web app can tell staff apart, and
   * whether a diner still has to pick favourite cuisines
   */
  async getMe(
    user: User,
    membership: TenantMembership | null,
  ): Promise<MeResponse> {
    if (!membership) {
      const needsCuisines =
        user.role === 'MEMBER' &&
        (await this.prisma.userCuisine.count({
          where: { userId: user.id },
        })) === 0;
      return { ...toUserResponse(user), membership: null, needsCuisines };
    }

    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: membership.restaurantId },
      select: { name: true },
    });
    return {
      ...toUserResponse(user),
      membership: {
        restaurantId: membership.restaurantId,
        restaurantName: restaurant.name,
        role: membership.role,
      },
      needsCuisines: false,
    };
  }

  /**
   * Logout user by deleting their session
   */
  async logout(sessionId: string): Promise<void> {
    await this.sessionService.deleteSession(sessionId);
  }
}
