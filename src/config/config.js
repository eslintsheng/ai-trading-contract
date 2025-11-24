import dotenv from 'dotenv';
import { ethers } from 'ethers';

dotenv.config();

export const config = {
  // 区块链网络配置 (默认使用 Arbitrum One 的公共 RPC，手续费较低适合网格)
  rpcUrl: process.env.RPC_URL || 'https://arb1.arbitrum.io/rpc',
  privateKey: process.env.PRIVATE_KEY,
  
  // 交易对配置 (示例: WETH/USDC)
  tradingPair: {
    baseToken: 'WETH',
    quoteToken: 'USDC',
    // 这里使用 Arbitrum 上的真实地址作为示例
    baseTokenAddress: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', 
    quoteTokenAddress: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    poolAddress: '0xC31E54c7a869B9FcBEcc14363CF510d1c41fa443', // Uniswap V3 Pool 0.05%
  },

  // 网格策略默认配置
  strategy: {
    gridLines: 10,          // 网格数量
    priceRange: {           // 价格区间
      lower: 2000,
      upper: 3000
    },
    investment: 1000,       // 投入金额 (USDC)
  },

  // 模拟模式开关
  isSimulation: process.env.IS_SIMULATION !== 'false',
  
  // 价格监听配置
  priceMonitor: {
    interval: 2000, // 价格检查间隔（毫秒）
    historySize: 100, // 保留的历史价格数量（用于趋势分析）
  },
  
  // AI 模型配置
  ai: {
    enabled: process.env.AI_ENABLED !== 'false',
    modelName: 'Xenova/bert-base-uncased', // 可以替换为其他模型
  },
  
  // 交易配置
  trading: {
    minOrderSize: 0.001, // 最小订单大小（ETH）
    maxPositionSize: 1.0, // 最大持仓（ETH）
    stopLossPercent: 2, // 止损百分比
    takeProfitPercent: 5, // 止盈百分比
    leverage: 1, // 杠杆倍数（1 = 现货，>1 = 合约）
  },
  
  // 服务器配置
  server: {
    port: process.env.PORT || 3000,
  },
};

