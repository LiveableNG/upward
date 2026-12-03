import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { GetMarketListUseCase, MarketListResponseDto } from './get-market-list.use-case'

@Injectable()
export class RemoveMarketListItemUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly getMarketListUseCase: GetMarketListUseCase,
  ) {}

  async execute(
    userIdentifier: number | string,
    offeringId: number,
  ): Promise<MarketListResponseDto> {
    const userId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!userId) throw new NotFoundException('User not found')

    await this.marketListRepo.removeByUserAndOffering(userId, offeringId)
    return this.getMarketListUseCase.execute(userId)
  }
}
