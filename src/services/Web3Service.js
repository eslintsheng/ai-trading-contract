import { ethers } from 'ethers';
import { config } from '../config/config.js';
import { logger } from '../utils/logger.js';
import Decimal from 'decimal.js';

// Uniswap V3 Pool 最小 ABI，仅用于获取 slot0 (价格信息)
const POOL_ABI = [
  "function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)"
];

export class Web3Service {
  constructor() {
    // 初始化 Provider (连接到区块链节点)
    this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
    
    // 初始化 Pool 合约实例
    this.poolContract = new ethers.Contract(
      config.tradingPair.poolAddress,
      POOL_ABI,
      this.provider
    );
    
    logger.info(`Web3 服务已初始化，连接节点: ${config.rpcUrl}`);
  }

  /**
   * 获取 Uniswap V3 实时价格
   * 注意: Uniswap V3 价格计算基于 sqrtPriceX96
   */
  async getCurrentPrice() {
    try {
      const [sqrtPriceX96] = await this.poolContract.slot0();
      
      // 计算公式: price = (sqrtPriceX96 / 2^96)^2
      // 这里的价格是 Token1/Token0 的比率 (需要根据 Decimals 调整，这里假设 WETH/USDC 都是 18/6 decimals)
      // Arbitrum WETH (18), USDC (6)
      
      const x96 = new Decimal(sqrtPriceX96.toString());
      const q96 = new Decimal(2).pow(96);
      const priceRaw = x96.dividedBy(q96).pow(2);
      
      // 调整精度: Price * 10^(Decimal0 - Decimal1) -> WETH(18) / USDC(6)
      // 实际上 Pool 是 WETH/USDC，通常 WETH 是 token0 还是 token1 取决于地址排序
      // WETH: 0x82af... < USDC: 0xaf88... -> WETH 是 token0
      // 价格单位: USDC per WETH
      const decimalAdjustment = new Decimal(10).pow(18 - 6); // 12
      const finalPrice = priceRaw.times(new Decimal(10).pow(6)).dividedBy(new Decimal(10).pow(18)); 
      // 修正: (sqrtPrice / 2^96)^2 * (10^decimal_token0 / 10^decimal_token1) 
      // 对于 WETH/USDC pool (token0/token1)
      // Price = (token1/token0)
      
      // 修正: P_human = P_raw * (10^decimal_token0 / 10^decimal_token1)
      // WETH(18) -> USDC(6): need * 10^12
      const adjustedPrice = priceRaw.times(new Decimal(10).pow(12));
      
      // 如果算出来非常小(0.000...), 说明方向反了，取倒数
      if (adjustedPrice.lessThan(1)) {
           return new Decimal(1).dividedBy(adjustedPrice).toNumber();
      }

      return adjustedPrice.toNumber();
    } catch (error) {
      logger.error(`获取链上价格失败: ${error.message}`);
      return null;
    }
  }

  /**
   * 模拟执行交易
   */
  async executeTrade(signal) {
    // 真实环境中，这里会构建 Transaction 并通过 this.wallet.sendTransaction 发送
    logger.info(`🚀 [模拟执行] 正在链上提交交易: ${signal.type} 价格: ${signal.price}`);
    
    await new Promise(resolve => setTimeout(resolve, 1000)); // 模拟网络延迟
    
    logger.info(`✅ [模拟成功] 交易确认! Hash: 0xsimulated_${Date.now()}`);
  }
}

